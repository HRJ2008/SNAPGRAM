const { app, BrowserWindow, shell } = require("electron");
const path = require("node:path");
const siteUrl = "https://snapgram-7n74.onrender.com";

function createWindow() {
  const window = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 360,
    minHeight: 560,
    show: false,
    title: "Snapgram",
    icon: path.join(__dirname, "snapgram.png"),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  window.once("ready-to-show", () => window.show());
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://") || url.startsWith("mailto:"))
      shell
        .openExternal(url)
        .catch((error) =>
          console.error("Could not open external link:", error),
        );
    return { action: "deny" };
  });
  window.webContents.on("will-navigate", (event, url) => {
    try {
      const protocol = new URL(url).protocol;
      if (protocol === "mailto:") {
        event.preventDefault();
        shell
          .openExternal(url)
          .catch((error) => console.error("Could not open email link:", error));
      } else if (protocol !== "https:") {
        event.preventDefault();
      }
    } catch {
      event.preventDefault();
    }
  });
  window.loadURL(siteUrl);
}

app.setAppUserModelId("com.hrj2008.snapgram");
app.whenReady().then(createWindow);
app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
