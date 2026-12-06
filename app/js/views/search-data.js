// The search files of this page, one loader for the Search page and the journal's meaning search.
import { makeSearchData, embed, knowsAWord, MODEL } from '../core/search.js';

export const searchData = makeSearchData();

// A model loaded by either page counts as loaded for both (the journal then needs no consent for the download).
let loaded = false;
const fetchModel = searchData.fetchModel.bind(searchData);
searchData.fetchModel = () => fetchModel().then((m) => { loaded = true; return m; });
/** The journal browser's meaning search: the static model of the Search page (about 4 MB, once). */
export const journalMeaning = {
  size: 'about 4 MB',
  // True when the model needs no download: loaded on this page, or in the offline copy (sw.js caches it on first use).
  async cached() {
    if (loaded) return true;
    try { return !!(await globalThis.caches?.match(new URL(`model/${MODEL}.bin`, globalThis.document?.baseURI ?? globalThis.location?.href).href)); } catch { return false; }
  },
  load: () => searchData.fetchModel().then((m) => ({ embed: (t) => embed(m, t), knows: (q) => knowsAWord(m, q) })),
};
