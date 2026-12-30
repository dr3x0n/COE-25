export function renderFooter(host, connected) {
  host.innerHTML = `<footer class="footer"><span>COE25 HUB${connected ? '' : ' · Backend not connected'}</span>
    <a href="#/terms">Terms</a><a href="#/privacy">Privacy</a><a href="#/contact">Contact</a></footer>`;
}
