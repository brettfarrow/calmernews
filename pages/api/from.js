import { apiHandler } from '../../server/api';
import { loadNews } from '../../server/hn';
import { newsParams } from '../../server/query';

export default apiHandler(
  (query) => loadNews(query, true),
  (query) => newsParams(query, true),
);
