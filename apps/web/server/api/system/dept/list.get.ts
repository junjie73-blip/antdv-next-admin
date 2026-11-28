import { ALL_DEPTS_FLAT } from '../../../utils/db/dept';
import { paginateList } from '../../../utils/pagination';
import { success } from '../../../utils/response';
import { defineRoute } from '../../../runtime';

export default defineRoute({
  handler({ query }) {
    const parentId = query.parentId;
    const keyword = query.keyword;

    let items = [...ALL_DEPTS_FLAT];

    if (parentId !== undefined && parentId !== null && parentId !== '') {
      items = items.filter((d) => d.parentId === Number(parentId));
    }

    if (keyword) {
      const kw = String(keyword).toLowerCase();
      items = items.filter((d) => d.name.toLowerCase().includes(kw));
    }

    return success(paginateList(items, query), '获取部门列表成功');
  },
  method: 'GET',
  path: '/system/dept',
});
