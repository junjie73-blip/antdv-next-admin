import { success } from '../../../utils/response';
import { defineRoute } from '../../../runtime';

/**
 * legacy 里 GET /system/user/options 被 role.fake.ts 与 user.fake.ts 重复注册，
 * fake-server 首个命中生效（role 文件按字母序先加载），所以生效响应是 role 的静态名单；
 * 按用户 ID 查找对应的选项数据。
 */
export default defineRoute({
  handler: () =>
    success(
      [
        { label: '张三', value: 101 },
        { label: '李四', value: 102 },
        { label: '王五', value: 103 },
        { label: '赵六', value: 104 },
        { label: '孙七', value: 105 },
        { label: '周八', value: 106 },
        { label: '吴九', value: 107 },
        { label: '郑十', value: 108 },
      ],
      '获取用户选项成功',
    ),
  method: 'GET',
  module: 'system/role',
  path: '/system/user/options',
});
