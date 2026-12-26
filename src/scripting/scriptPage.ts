import { ScriptStore } from './scriptStore.ts';
import * as monaco from "monaco-editor";
import EditorWorker from "monaco-editor/editor/editor.worker?worker";
import "./data/krunkscript.ts";
import "./completion.ts";
import { getName, getParam, getInsert, getParent } from './completion.ts';

self.MonacoEnvironment = { getWorker: () => new EditorWorker() };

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
if (!scriptArea) {
    throw new Error("Script area does not exist");
}
const editor = monaco.editor.create(scriptArea, {
    wordBasedSuggestions: "off",
    language: "krunkscript",
    theme: "krunk-dark",
    automaticLayout: true,
});

//console.log(getName("addCube(aid: str, colr: str): obj"));
//console.log(getName("PI: num"));
//console.log(getName("SCENE"));

//console.log(getParam("addCube(aid: str, colr: str): obj"));
//console.log(getParam("PI: num"));
//console.log(getParam("clear()"));
//console.log(getParam("SCENE"));

//console.log(getInsert("addCube(aid: str, colr: str): obj"));
//console.log(getInsert("PI: num"));
//console.log(getInsert("clear()"));
//console.log(getInsert("SCENE"));

//console.log(getParent("GAME.SCENE.add"));
//console.log(getParent("num x = GAME."));
//console.log(getParent("obj ball = cre"));

const showFile = (name: string): void => {
    openFile = name;
    const scriptContent = scriptStore.check(openFile) ?? "";
    editor.setValue(scriptContent);
};
let openFile = "client";

showFile(openFile);

editor.onDidChangeModelContent(() => {
    scriptStore.put(openFile, editor.getValue());
});

for (const name of scriptFiles) {
    const button = document.getElementById(name);
    if (!button) throw new Error(`Button ${name} does not exist`);

    button.addEventListener("click", () => showFile(name));
}

document.getElementById("validate")?.addEventListener("click", () => {
    const scriptContent = scriptStore.check(openFile);
    if (scriptContent === undefined) {
        console.warn(`${openFile} script is missing`);
    }

    console.log(`${openFile} script content:`, scriptContent);

});