import { contextBridge, ipcRenderer } from "electron";

const roleArg = process.argv.find((arg) => arg.startsWith("--motion-midi-role="));
const role = roleArg?.split("=")[1] === "worker" ? "worker" : "ui";

contextBridge.exposeInMainWorld("motionMidi", {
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
