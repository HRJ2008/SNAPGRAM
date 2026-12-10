const get = (id) => document.getElementById(id);
const visitor = Array.from(crypto.getRandomValues(new Uint8Array(24)),
  (byte) => byte.toString(16).padStart(2, '0')).join('');
const stream = new EventSource(`/events?id=${visitor}`);
const start = get('start');
const chat = get('chat');
const input = get('message');
const messages = get('messages');
const messageArea = get('message-area');
const emojiPicker = get('emoji-picker');
const emojiToggle = get('emoji-toggle');
const emojiOptions = get('emoji-options');
const svgNamespace = 'http://www.w3.org/2000/svg';
let ready = false;
let state = 'idle';
let room = null;
let changingChat = false;
let sending = false;

const states = {
  idle: ['', '', '', ''],
  waiting: ['Searching', 'Waiting for a match', 'Finding someone…', 'You’ll connect as soon as another person is ready to chat.'],
  'finding-next': ['Searching', 'Finding another user…', 'Finding another user…', 'Waiting for someone else to start a chat or select Next.'],
  connected: ['Connected', 'Online now', 'You’re connected', 'Say hello to start the conversation.'],
  ended: ['Disconnected', 'Chat ended', 'This chat has ended', 'Select Next to find someone new.'],
  left: ['Chat ended', 'You left the chat', 'You left the chat', 'Select Next to find someone new.'],
  'partner-left': ['Partner left', 'Your partner left the chat', 'Your partner left the chat', 'Select Next to find another user.'],
  offline: ['Reconnecting', 'Connection lost', 'Reconnecting…', 'Chat will be available when you’re back online.'],
};

function showEmojis(open) {
  emojiOptions.hidden = !open;
  emojiToggle.setAttribute('aria-expanded', String(open));
}

function updateControls() {
  get('start-button').disabled = !ready || changingChat;
  get('next').disabled = !ready || changingChat || state === 'waiting' || state === 'finding-next';
  get('disconnect').disabled = !ready || changingChat;
  input.disabled = !ready || state !== 'connected' || changingChat;
  emojiToggle.disabled = input.disabled;
  if (input.disabled) showEmojis(false);
  get('send-button').disabled = input.disabled || sending || !input.value.trim();
}

function setState(nextState, nextRoom, partner) {
  const wasConnected = state === 'connected';
  const wasInChat = state !== 'idle';
  const searching = nextState === 'waiting' || nextState === 'finding-next';
  if (nextState === 'idle' || searching || (nextRoom && room !== nextRoom)) {
    messages.replaceChildren();
    input.value = '';
  }
  state = nextState;
  room = nextRoom;
  chat.hidden = state === 'idle';
  get('landing').hidden = !chat.hidden;
  chat.classList.toggle('connected', state === 'connected');
  chat.classList.toggle('searching', searching);
  get('next-label').textContent = searching ? 'Finding…' : 'Next';
  const profile = state === 'connected' ? partner : null;
  for (const location of ['side', 'chat']) {
    get(`${location}-name`).textContent = profile?.name ?? 'Stranger';
    const age = get(`${location}-age`);
    age.textContent = profile ? `Age ${profile.age}` : '';
    age.hidden = !profile;
  }
  const [sidebar, header, title, copy] = states[state];
  get('side-status').textContent = sidebar;
  get('chat-status').textContent = header;
  get('empty-title').textContent = title;
  get('empty-copy').textContent = copy;
  get('empty').hidden = state === 'connected' && messages.childElementCount > 0;
  messageArea.classList.toggle('partner-left', state === 'partner-left');
  if (state === 'partner-left') messageArea.scrollTop = messageArea.scrollHeight;
  get('chat-error').hidden = true;
  updateControls();
  if (!wasConnected && state === 'connected') input.focus();
  if (wasInChat && state === 'idle') {
    get('start-button').focus();
    window.scrollTo(0, 0);
  }
}

stream.addEventListener('presence', (event) => {
  const count = JSON.parse(event.data);
  get('count').textContent = `${count.toLocaleString()} ${count === 1 ? 'user' : 'users'} online`;
  get('counter').classList.add('online');
});
stream.addEventListener('state', (event) => {
  const update = JSON.parse(event.data);
  ready = true;
  setState(update.state, update.room, update.partner);
});
stream.addEventListener('error', () => {
  ready = false;
  get('count').textContent = 'Reconnecting…';
  get('counter').classList.remove('online');
  if (state !== 'idle') setState('offline', room);
  else updateControls();
});
stream.addEventListener('message', (event) => {
  const { message, own, room: messageRoom } = JSON.parse(event.data);
  if (messageRoom !== room || state !== 'connected') return;
  const bubble = document.createElement('div');
  bubble.className = own ? 'bubble own' : 'bubble';
  if (!own) {
    const avatar = document.createElement('span');
    const icon = document.createElementNS(svgNamespace, 'svg');
    const use = document.createElementNS(svgNamespace, 'use');
    avatar.className = 'avatar';
    avatar.setAttribute('aria-hidden', 'true');
    icon.setAttribute('class', 'icon');
    use.setAttribute('href', '#user');
    icon.append(use);
    avatar.append(icon);
    bubble.append(avatar);
  }
  const text = document.createElement('p');
  text.textContent = message;
  bubble.append(text);
  get('empty').hidden = true;
  messages.append(bubble);
  if (messages.childElementCount > 300) messages.firstElementChild.remove();
  messageArea.scrollTop = messageArea.scrollHeight;
});

async function send(data) {
  const response = await fetch('/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Visitor': visitor },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error(`Request failed (${response.status})`, { cause: response.status });
}

async function changeChat(data, errorId) {
  if (!ready || changingChat) return;
  changingChat = true;
  const error = get(errorId);
  error.hidden = true;
  updateControls();
  try {
    await send(data);
  } catch {
    error.textContent = 'Could not update the chat. Please try again.';
    error.hidden = false;
  } finally {
    changingChat = false;
    updateControls();
    if (state === 'connected') input.focus();
    if (data.action === 'leave' && state === 'idle') get('start-button').focus();
  }
}

start.addEventListener('submit', (event) => {
  event.preventDefault();
  const name = get('name');
  if (!name.value.trim()) {
    name.setCustomValidity('Enter your name.');
    name.reportValidity();
    return;
  }
  changeChat({ action: 'join', name: name.value.trim(), age: get('age').valueAsNumber,
    agreed: get('agree').checked }, 'start-error');
});
get('name').addEventListener('input', (event) => event.target.setCustomValidity(''));
get('next').addEventListener('click', () => changeChat({ action: 'next' }, 'chat-error'));
get('disconnect').addEventListener('click', () => changeChat({ action: 'leave' }, 'chat-error'));
input.addEventListener('input', updateControls);
for (const emoji of ['😀', '😂', '😊', '😍', '😎', '🤔', '😅', '😭', '👋', '👍', '👏', '🙌', '❤️', '🔥', '🎉', '✨']) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = emoji;
  emojiOptions.append(button);
}
emojiToggle.addEventListener('click', () => showEmojis(emojiOptions.hidden));
emojiOptions.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button || input.disabled) return;
  const { selectionStart, selectionEnd } = input;
  const emoji = button.textContent;
  if (input.value.length - (selectionEnd - selectionStart) + emoji.length <= input.maxLength) {
    input.setRangeText(emoji, selectionStart, selectionEnd, 'end');
    updateControls();
  }
  showEmojis(false);
  input.focus();
});
document.addEventListener('click', (event) => {
  if (!emojiPicker.contains(event.target)) showEmojis(false);
});
emojiPicker.addEventListener('focusout', (event) => {
  if (!emojiPicker.contains(event.relatedTarget)) showEmojis(false);
});
emojiPicker.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || emojiOptions.hidden) return;
  showEmojis(false);
  emojiToggle.focus();
});
get('compose').addEventListener('submit', async (event) => {
  event.preventDefault();
  const value = input.value;
  const messageRoom = room;
  if (!ready || !messageRoom || sending || !value.trim()) return;
  sending = true;
  const error = get('chat-error');
  error.hidden = true;
  updateControls();
  try {
    await send({ action: 'message', text: value, room: messageRoom });
    if (room === messageRoom && input.value === value) input.value = '';
  } catch (failure) {
    if (room === messageRoom) {
      error.textContent = failure.cause === 422
        ? 'FOR PRIVACY HERE YOU CANNOT DISPLAY YOUR PRIVATE DETAILS'
        : 'Message could not be sent. Please try again.';
      error.hidden = false;
    }
  } finally {
    sending = false;
    updateControls();
    if (room === messageRoom && ready) input.focus();
  }
});

const information = {
  about: ['About Snapgram', 'Snapgram matches two visitors for a one-to-one text chat. Only your current match sees the name and age you enter.'],
  safety: ['Safety', 'Keep personal details private. Use Disconnect or Next whenever you want to leave a conversation.'],
  terms: ['Terms of Service', 'Use Snapgram only if you are 18 or older. By starting a chat, you agree to follow the Community Guidelines.'],
  guidelines: ['Community Guidelines', 'Treat the other person with respect. Do not threaten, harass, spam, or share someone else’s private information.'],
};
for (const button of document.querySelectorAll('[data-info]')) {
  button.addEventListener('click', () => {
    const [title, copy] = information[button.dataset.info];
    get('info-title').textContent = title;
    get('info-copy').textContent = copy;
    get('info').showModal();
  });
}
