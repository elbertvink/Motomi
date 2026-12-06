// CommonJS so it can run in Electron's sandboxed renderer (sandboxed preloads cannot be ES modules).
const { contextBridge, ipcRenderer } = require("electron");

const roleArg = process.argv.find((arg) => arg.startsWith("--motomi-role="));
const role = roleArg?.split("=")[1] === "worker" ? "worker" : "ui";

contextBridge.exposeInMainWorld("motomi", {
  isElectron: true,
  role,
  sendRuntimeCommand(command) {
    ipcRenderer.send("runtime:command", command);
  },
  onRuntimeCommand(listener) {
    const wrapped = (_event, command) => listener(command);
    ipcRenderer.on("runtime:command:to-worker", wrapped);
    return () => ipcRenderer.removeListener("runtime:command:to-worker", wrapped);
  },
  publishRuntimeState(state) {
    ipcRenderer.send("runtime:state:from-worker", state);
  },
  onRuntimeState(listener) {
    const wrapped = (_event, state) => listener(state);
    ipcRenderer.on("runtime:state:to-ui", wrapped);
    return () => ipcRenderer.removeListener("runtime:state:to-ui", wrapped);
  },
});
