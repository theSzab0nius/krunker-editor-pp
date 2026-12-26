import * as monaco from "monaco-editor";

monaco.languages.register({ id: "krunkscript", extensions: [".krnk"] });

monaco.languages.setMonarchTokensProvider("krunkscript", {
    types: ["num", "str", "bool", "obj"],
    keywords: [
        "public", "action", "return", "if", "else", "for", "while", "break", "continue",
        "addTo", "remove", "lengthOf", "notEmpty", "hasProp", "toStr", "toNum",
        "true", "false",
    ],

    tokenizer: {
        root: [
            // # until the end of the line
            [/#.*/, "comment"],

            // "text" or 'text', where \" and \' don't end it
            [/"(?:\\.|[^"\\])*"/, "string"],
            [/'(?:\\.|[^'\\])*'/, "string"],

            // 0xff, 12, 0.5
            [/0[xX][0-9a-fA-F]+/, "number"],
            [/\d+(?:\.\d+)?/, "number"],

            // GAME, UI... capitals followed by a dot
            [/[A-Z][A-Z0-9_]*(?=\.)/, "constant"],

            // a word followed by ( is a call, unless it's a keyword
            [/[a-zA-Z_]\w*(?=\s*\()/, {
                cases: { "@types": "type", "@keywords": "keyword", "@default": "function" },
            }],

            // any other word
            [/[a-zA-Z_]\w*/, {
                cases: { "@types": "type", "@keywords": "keyword", "@default": "identifier" },
            }],
        ],
    },
});

monaco.languages.setLanguageConfiguration("krunkscript", {
    comments: { lineComment: "#" },
    brackets: [["{", "}"], ["(", ")"], ["[", "]"]],
    autoClosingPairs: [
        { open: "{", close: "}" },
        { open: "(", close: ")" },
        { open: "[", close: "]" },
        { open: '"', close: '"' },
        { open: "'", close: "'" },
    ],
    folding: {
    markers: {
        start: /^\s*#\s*region\b/,
        end: /^\s*#\s*endregion\b/,
    },
},
});

monaco.editor.defineTheme("krunk-dark", {
    base: "vs-dark",
    inherit: true,
    rules: [
        { token: "function", foreground: "dcdcaa" },
        { token: "constant", foreground: "4fc1ff" },
    ],
    colors: {},
});