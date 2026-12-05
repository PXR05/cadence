(() => {
  function fallbackCopy(text) {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.top = "0";
    textarea.style.left = "0";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();

    let copied = false;
    try {
      copied = document.execCommand("copy");
    } catch {
      copied = false;
    }

    textarea.remove();
    return copied;
  }

  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
      }
    }
    return fallbackCopy(text);
  }

  document.querySelectorAll("[data-copy]").forEach((button) => {
    let resetTimer;

    button.addEventListener("click", async () => {
      const target = document.querySelector(button.dataset.copy);
      if (!target) return;

      const copied = await copyText(target.textContent.trim());

      window.clearTimeout(resetTimer);
      button.dataset.copied = copied ? "true" : "error";

      resetTimer = window.setTimeout(() => {
        delete button.dataset.copied;
      }, 1400);
    });
  });
})();
