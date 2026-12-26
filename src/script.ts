
export function setupScriptButton(button: HTMLButtonElement): void {
    button.addEventListener('click', () => {

        window.open("/script-tab.html", "script-tab");

    });
}