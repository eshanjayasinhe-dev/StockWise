/** Accessible confirmation built on the native dialog (focus trap and Escape included). */
export function confirmAction(message: string, action: string): Promise<boolean> {
  return new Promise((resolve) => {
    const dialog = document.createElement("dialog");
    dialog.className = "confirm";
    dialog.innerHTML = '<form method="dialog"><p></p><div><button value="no" autofocus>Cancel</button><button value="yes" class="danger"></button></div></form>';
    dialog.querySelector("p")!.textContent = message;
    dialog.querySelector(".danger")!.textContent = action;
    dialog.onclose = () => { resolve(dialog.returnValue === "yes"); dialog.remove(); };
    document.body.append(dialog);
    dialog.showModal();
  });
}
