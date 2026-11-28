import { SECURITY_AI_POLICIES } from '../../../utils/db/security-advanced';
import { success } from '../../../utils/response';
import { defineRoute } from '../../../runtime';

export default defineRoute({
  handler() {
    return success([...SECURITY_AI_POLICIES], 'ok');
  },
  method: 'GET',
  path: '/security/ai-policy',
});
