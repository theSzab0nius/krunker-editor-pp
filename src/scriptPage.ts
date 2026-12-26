import { ScriptStore } from './scriptStore.ts';

const scriptStore = new ScriptStore();
const scriptFiles = ["client", "server", "shared"];
const debug = false;

for (const script of scriptFiles) {
  const localScript = await scriptStore.load(script);
  if (localScript !== null) {
    scriptStore.put(script, localScript);
  }
}

const clientScript = scriptStore.check("client");
const serverScript = scriptStore.check("server");
const sharedScript = scriptStore.check("shared");

const exists = clientScript !== undefined && serverScript !== undefined && sharedScript !== undefined;

if (!exists) {
    console.warn("One or more scripts do not exist");

    for (const script of scriptFiles) {
        const scriptContent = scriptStore.check(script);
        if (scriptContent === undefined) {
        scriptStore.put(script, `# ${script} script`);
        }
    }
}

if (debug) {
    console.log("script");

    
    for (const script of scriptFiles) {
      const scriptContent = scriptStore.check(script);
      console.log(`${script} script content:`, scriptContent);
    }
    
}

const scriptArea = document.getElementById("script-area");
if (!(scriptArea instanceof HTMLTextAreaElement)) {
  throw new Error("Script area does not exist");
}



const showFile = (name: string): void => {
  openFile = name;
  scriptArea.value = scriptStore.check(openFile) ?? "";
};
let openFile = "client";

showFile(openFile);

scriptArea.addEventListener("input", () => {
  scriptStore.put(openFile, scriptArea.value);
});

for (const name of scriptFiles) {
  const button = document.getElementById(name);
  if (!button) throw new Error(`Button ${name} does not exist`);

  button.addEventListener("click", () => showFile(name));
}

document.getElementById("validate")?.addEventListener("click", () => {
  for (const script of scriptFiles) {
    const scriptContent = scriptStore.check(script);
    if (scriptContent === undefined) {
      console.warn(`${script} script is missing`);
    }
  }
});