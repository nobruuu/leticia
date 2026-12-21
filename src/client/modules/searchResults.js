import { watch } from 'vue';
import Axios from 'axios';

import { backendApiUrl } from '../services/Constants';

// Both search views call this during mount. Vue stops the watcher on unmount.
export function watchSearchResults(view) {
  return watch([
    () => view.$route.query.q || '',
    () => Number(view.$route.query.p) || 1
  ], async ([query, page], previous, onCleanup) => {
    view.sendKeystrokeBuffer();
    view.sendMouseBuffer();

    // The input is editable. Only the confirmed route selects the results.
    view.query = query;
    view.currentPage = page;
    view.displayFullSearch = !query || query === '*';
    if (view.displayFullSearch) return;

    view.serpStatus = 'loading';
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    try {
      const { data } = await Axios.get(`${backendApiUrl}/search`, {
        params: { q: query, p: page },
        signal: controller.signal
      });
      if (controller.signal.aborted) return;
      view.numResults = data.result.numFound || 0;
      view.numStart = data.result.start || 0;
      view.searchResults = data.result.docs || [];
      view.serpStatus = view.searchResults.length ? 'results' : 'empty';
    } catch (error) {
      if (controller.signal.aborted) return;
      console.error(error);
      alert('An error occurred while performing search [Code 472]');
      view.serpStatus = 'empty';
    }
  }, { immediate: true });
}
