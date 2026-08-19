import "./style.css";

document.querySelector("#settings")?.addEventListener("click", () => {
  void browser.runtime.openOptionsPage();
});
