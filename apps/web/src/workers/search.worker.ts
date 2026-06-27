import type { SearchDocument } from '../types';

interface SearchRequest {
  requestId: string;
  query: string;
  documents: SearchDocument[];
}

self.addEventListener('message', (event: MessageEvent<SearchRequest>) => {
  const { requestId, query, documents } = event.data;
  const terms = query.toLocaleLowerCase().split(/\s+/u).filter(Boolean);
  const results = documents
    .map((document) => {
      const haystack = `${document.title}\n${document.folder}\n${document.tags.join(' ')}\n${document.content}`.toLocaleLowerCase();
      const score = terms.reduce((total, term) => total + (haystack.includes(term) ? 1 : 0), 0);
      return { id: document.id, score };
    })
    .filter((result) => result.score === terms.length)
    .sort((a, b) => b.score - a.score)
    .map((result) => result.id);
  self.postMessage({ requestId, results });
});
