import { SECURITY_MASK_POLICIES } from '../../../utils/db/security-advanced';
import { success } from '../../../utils/response';
import { defineRoute } from '../../../runtime';

export default defineRoute({
  handler() {
    return success([...SECURITY_MASK_POLICIES], 'ok');
  },
  method: 'GET',
  path: '/security/mask-policy',
});
