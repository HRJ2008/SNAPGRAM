import {test, expect} from "@playwright/test";

test.use({
  launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] },
  viewport: {width: 360, height: 740}
});

// Only the account and signaling transport are fixtures. Chrome negotiates
// two actual peer connections and sends generated microphone/camera tracks.
async function setup(page, id, peer) {
  await page.route("**/api/calls/ice", route=>route.fulfill({json:{iceServers:[]}}));
  await page.route("**/src/lib/supabase.js*", route=>route.fulfill({
    contentType:"application/javascript",
    body:`
      const user = {id: "${id}"};
      const bus = new BroadcastChannel("call-test");
      const profile = {display_name:user.id, snapgram_id:user.id + "_0001"};
      const peer = {display_name:"${peer}", snapgram_id:"${peer}_0001"};
      export const partialConfig=false,googleEnabled=()=>false;
      export const query=async req=> (await req).data;
      export const db={
        auth:{
          onAuthStateChange(fn){fn('INITIAL_SESSION',{user});return {data:{subscription:{unsubscribe(){}}}}},
          getSession(){return {data:{session:{access_token:'fixture'}}}},
        },
        from(table){
          const data=table==='profiles'?profile:table==='messages'?[]:[{chat_id:'shared',activity:1,peer}];
          return new Proxy({data},{get:(obj,key)=>key==='then'?undefined:key==='data'?data:function(){return this}})
        },
        channel(topic){return {
          on(type,filter,fn){if(type==='broadcast'&&filter.event==='signal')bus.onmessage=e=>fn({payload:e.data});return this;},
          subscribe(fn){fn('SUBSCRIBED');return this}
        }},
        removeChannel(){},
        rpc(fn,args){
          if(fn!=='signal_call')throw Error('Unexpected RPC');
          bus.postMessage({call:args.call_id,chat:args.target_chat,action:args.action,
            video:args.video,sdp:args.sdp, sent:Date.now()/1000, name:user.id, username:profile.snapgram_id});
          return {data:null}
        }
      }
    `
  }));
  await page.goto("/");
  await expect(page.locator(".entry")).toBeVisible();
}
const button=(page,name)=>page.getByRole("button",{name,exact:true});
test("two mobile peers can decline, accept, mute, toggle video and disconnect", async ({page,context})=>{
  test.setTimeout(90000);
  const other=await context.newPage();
  await Promise.all([setup(page,"Riya","Asha"),setup(other,"Asha","Riya")]);
  await button(page,"Calls").click();
  const search = page.getByRole("searchbox", {name:"Search calls"});
  await search.fill("unknown");
  await expect(page.locator(".call-row")).toHaveCount(0);
  await search.fill("@Asha");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
  await button(page,"Voice call · Asha").click();
  await expect(button(other,"Decline")).toBeVisible({timeout:12000});
  await expect(other.locator(".call video")).toHaveCount(0);
  await button(other,"Decline").click();
  await expect(page.locator(".call")).toContainText("Call declined");
  await button(page,"Close").click();
  await expect(page.getByRole("img",{name:"Outgoing"})).toBeVisible();
  await button(other,"Calls").click();
  await expect(other.getByRole("img",{name:"Incoming"})).toBeVisible();
  await button(page,"Back to chats").click();
  await page.locator(".entry").click();
  for(const mode of ["Voice","Video"]){
    await button(page,mode+" call").click();
    await expect(button(other,"Accept")).toBeVisible({timeout:12000});
    await button(other,"Accept").click();
    for (const side of [page,other]) {
      await expect(side.locator(".call-time")).toBeVisible({timeout:15000});
      await expect.poll(()=>side.locator(".peer-view").evaluate(el=>el.srcObject.getAudioTracks()[0]?.readyState)).toBe("live");
      await expect.poll(()=>side.locator(".peer-view").evaluate(el=>el.currentTime)).toBeGreaterThan(0);
      if(mode==="Video") {
        await expect.poll(()=>side.locator(".peer-view").evaluate(el=>el.videoWidth)).toBeGreaterThan(0);
        await button(side,"Turn camera off").click();
        await expect(side.locator(".self-view")).toHaveCount(0);
        await button(side,"Turn camera on").click();
      } else await expect(side.locator(".self-view")).toHaveCount(0);
    }
    await button(page,"Mute").click();
    await button(page,"Unmute").click();
    await button(other,"End call").click();
    await expect(page.locator(".call")).toContainText("Call ended");
    await button(page,"Close").click();
    await expect(other.locator(".call")).toHaveCount(0);
  }
});
