import { emptyState } from '../components/states.js';
import { link } from '../components/ui.js';
import { homeFor, rolesOf } from '../js/auth/permissions.js';

export const notFound = () => [emptyState({ title: 'Page not found', text: 'That address does not exist.', iconName: 'search', actions: [link('/', 'Go home')] })];
export const forbidden = ({ session }) => {
  const unverified = rolesOf(session).includes('unverified_student');
  return [emptyState({ title: 'You do not have access',
    text: unverified ? 'Verify your account to unlock this page.' : 'Your roles do not include permission for this page.', iconName: 'lock',
    actions: [link(homeFor(session), 'Go to my dashboard'), unverified && link('/app/verification', 'Verify my account', 'alt')] })];
};
