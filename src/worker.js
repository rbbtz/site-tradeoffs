/* Runs the plan search away from the page, so dragging and scrolling stay smooth. */
importScripts('site.js');
self.addEventListener('message', async ({ data }) => {
  const result = await Site.explore(data, (k, n) => {
    postMessage({ k, n });
  });
  postMessage({ result });
});
