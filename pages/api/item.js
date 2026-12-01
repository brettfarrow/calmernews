import { apiHandler } from '../../server/api';
import { loadItem } from '../../server/hn';
import { itemParams } from '../../server/query';

export default apiHandler(loadItem, itemParams);
