import { base44 } from '@/api/base44Client';
import { preparePersonalProfileAccess } from '@/lib/personalProfileAccess';
import { personalScope, readPersonalProfileBundle } from '@/lib/personalProfileIntegrity';

export default function loadPersonalProfile(user,currentScope) {
 return readPersonalProfileBundle({client:base44,scope:personalScope(user),currentScope,prepare:preparePersonalProfileAccess});
}
