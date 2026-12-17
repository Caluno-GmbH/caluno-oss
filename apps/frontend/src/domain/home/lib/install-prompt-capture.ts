export const INSTALL_PROMPT_EVENT = 'caluno:installprompt';

// The volunteer header marks the pages that render the install button. On
// every other route the browser keeps its own install UI.
export const INSTALL_PROMPT_ATTRIBUTE = 'data-install-prompt';

// Shared between the inline capture script and the React hook, so the
// property name is declared once.
export const INSTALL_PROMPT_GLOBAL = '__calunoInstallPrompt';

// Chrome fires beforeinstallprompt once per page load, often before React
// hydrates, so it is caught here and kept on window for the install button.
export const CAPTURE_INSTALL_PROMPT_SCRIPT = `window.addEventListener('beforeinstallprompt',function(e){if(!document.querySelector('[${INSTALL_PROMPT_ATTRIBUTE}]'))return;e.preventDefault();window.${INSTALL_PROMPT_GLOBAL}=e;window.dispatchEvent(new Event('${INSTALL_PROMPT_EVENT}'));});`;
