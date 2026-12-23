export default function (component) {
  const { parentElement, setTriggerValue } = component;
  const enterButton = parentElement.querySelector(".enter-button");
  if (!enterButton) return;

  enterButton.onclick = () => setTriggerValue("enter", true);
  return () => {
    enterButton.onclick = null;
  };
}
