// Swup executes body scripts again after replacing the page. Observe only
// this modal, and reuse HubSpot when another page has already loaded it.
(() => {
  const script = document.currentScript;
  const modal = script.closest('.js--modal');
  const { portalId, formId } = script.dataset;
  const observer = new MutationObserver(openIfActive);
  observer.observe(modal, { attributes: true, attributeFilter: ['class'] });
  openIfActive();

  function openIfActive() {
    if (!modal.classList.contains('g--modal-01--is-active')) return;
    observer.disconnect();

    function mount() {
      if (!modal.isConnected) return;
      window.hbspt.forms.create({
        region: 'na1', portalId, formId, target: '.g--form-hubspot-01',
      });
    }

    if (window.hbspt?.forms?.create) return mount();
    const embed = document.createElement('script');
    embed.src = 'https://js.hsforms.net/forms/embed/v2.js';
    embed.onload = mount;
    embed.onerror = () => {
      // Retry on the next open if the connection failed.
      observer.observe(modal, { attributes: true, attributeFilter: ['class'] });
    };
    document.head.appendChild(embed);
  }
})();
