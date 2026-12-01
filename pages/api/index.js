import { apiHandler } from '../../server/api';
import { loadNews } from '../../server/hn';
import { newsParams } from '../../server/query';

export default apiHandler(loadNews, (query) => newsParams(query));
