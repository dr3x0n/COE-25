import { el, html } from '../js/utils/dom.js';
import { api } from '../js/services/api.js';
import { photo, lead, link, row, cardGrid, docPanel } from '../components/ui.js';
import { createForm } from '../components/form.js';
import { resourcePage } from '../components/resource-page.js';

const cards = (list) => cardGrid(list.map(([path, title, text, iconName]) => ({ path, title, text, iconName })));

export const home = ({ session }) => [
  photo('Campus'),
  row(session ? link('/app/dashboard', 'Go to my dashboard') : link('/register', 'Join the hub'), link('/about', 'Learn more', 'alt')),
  el(`<div class="mq" aria-hidden="true"><div>${'Academics ★ Events ★ Community ★ Clubs ★ '.repeat(6)}</div></div>`),
  cards([['/academics', 'Academics', 'Courses, materials and timetables.', 'book'], ['/events', 'Events', 'Deadlines and campus activities.', 'calendar'],
    ['/community', 'Community', 'Groups, stories and messages.', 'users'], ['/opportunities', 'Opportunities', 'Internships and competitions.', 'briefcase']]),
];
export const about = () => [photo('About'), lead('COE25 HUB is a digital campus platform for DIT students.'), link('/contact', 'Contact us')];
export const academics = () => [photo('Classrooms'), cards([
  ['/app/courses', 'Courses', 'Log in to see your courses.', 'book'], ['/app/materials', 'Study materials', 'Notes and past papers.', 'folder'],
  ['/app/timetable', 'Timetable', 'Your weekly schedule.', 'clock']])];
export const campus = () => [photo('Library'), cardGrid([
  { title: 'Library', text: 'Study spaces and references.', iconName: 'book' },
  { title: 'Computer labs', text: 'Where the practicals happen.', iconName: 'building' },
  { path: '/events', title: 'Events', text: 'Tech talks and sports.', iconName: 'calendar' },
  { path: '/clubs', title: 'Student life', text: 'Clubs and teams.', iconName: 'club' }])];
export const community = ({ session }) => [photo('Student life'), cardGrid([
  { title: 'Join the conversation', text: 'Posts are visible to verified students.', iconName: 'users' }]),
  row(session ? link('/app/feed', 'Open the feed') : link('/login', 'Log in'))];

const publicList = (ctx, cfg) => [...resourcePage({ search: true, ...cfg }, ctx), row(link(cfg.cta[0], cfg.cta[1]))];
const card = (i) => ({ title: i.title || i.name, text: [i.date, i.venue, i.summary].filter(Boolean).join(' · ') });
export const events = (ctx) => publicList(ctx, { api: api.public.events, plural: 'events', tabs: ['Upcoming', 'Past'], card,
  empty: { title: 'No events yet', text: 'Published events will appear here.', iconName: 'calendar' }, cta: ['/register', 'Get notified'] });
export const clubs = (ctx) => publicList(ctx, { api: api.public.clubs, plural: 'clubs', card,
  empty: { title: 'No clubs listed yet', text: 'Approved clubs will appear here.', iconName: 'club' }, cta: ['/contact', 'Propose a club'] });
export const opportunities = (ctx) => publicList(ctx, { api: api.public.opportunities, plural: 'opportunities',
  tabs: ['All', 'Internships', 'Scholarships', 'Competitions'], card,
  empty: { title: 'No opportunities yet', text: 'New listings will appear here.', iconName: 'briefcase' }, cta: ['/register', 'Join to follow'] });

export const contact = () => [createForm({ submitLabel: 'Send message', success: 'Message sent.', reset: true, onSubmit: (v) => api.contact(v),
  fields: [{ name: 'name', label: 'Name' }, { name: 'email', label: 'Email', type: 'email' }, { name: 'message', label: 'Message', type: 'textarea' }] })];
export const terms = () => [docPanel([['Accounts', 'One account per student, with accurate details.'], ['Conduct', 'No harassment, cheating or illegal content.'],
  ['Moderation', 'Admins may remove content or suspend accounts.'], ['Marketplace', 'Students trade at their own responsibility.']])];
export const privacy = () => [docPanel([['What we collect', 'Name, email, programme and the content you post.'], ['Why', 'To run your account and campus features.'],
  ['Who sees it', 'Access depends on your role.'], ['Your rights', 'You can ask to correct or delete your data.']])];
