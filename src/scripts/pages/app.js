// src/scripts/pages/app.js
import routes from "../routes/routes";
import { getActiveRoute } from "../routes/url-parser";

class App {
  #content = null;
  #drawerButton = null;
  #navigationDrawer = null;

  constructor({ navigationDrawer, drawerButton, content }) {
    this.#content = content;
    this.#drawerButton = drawerButton;
    this.#navigationDrawer = navigationDrawer;
    this.#setupDrawer();
  }

  #setupDrawer() {
    if (!this.#drawerButton || !this.#navigationDrawer) return;
    this.#drawerButton.addEventListener("click", () => {
      const expanded =
        this.#drawerButton.getAttribute("aria-expanded") === "true";
      this.#drawerButton.setAttribute("aria-expanded", (!expanded).toString());
      this.#navigationDrawer.classList.toggle("open");
    });
  }

  async renderPage() {
    const url = getActiveRoute();
    const page = routes[url] || routes["/"];

    const html = await page.render();

    if (document.startViewTransition) {
      const transition = document.startViewTransition(() => {
        this.#content.innerHTML = html;
      });
      try {
        await transition.finished;
      } catch (e) {
      }
      await page.afterRender?.();
    } else {
      this.#content.innerHTML = html;
      await page.afterRender?.();
    }

    this.#setActiveNav(url);

    const main = document.querySelector("#main-content");
    if (main) main.focus();
  }

  #setActiveNav(route) {
    const links = document.querySelectorAll("#navigation-drawer a[data-route]");
    links.forEach((a) => {
      a.classList.toggle("active-nav", a.getAttribute("data-route") === route);
    });
  }
}

export default App;
