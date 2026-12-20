const githubUsername = 'minchopa';

export const site = {
  name: 'minchopa',
  title: 'minchopa — Indie Software',
  description:
    '불필요한 장식을 덜어내고 매일 꺼내 쓰기 편한 모바일과 데스크톱 앱을 설계합니다.',
  hero: {
    eyebrow: 'minchopa · Indie Software',
    heading: '작고 분명한 도구를 만듭니다.',
    body: '불필요한 장식을 덜어내고 매일 꺼내 쓰기 편한 모바일과 데스크톱 앱을 설계합니다.',
  },
  githubUsername,
  githubUrl: `https://github.com/${githubUsername}`,
  contact: {
    email: '',
    issuesUrl: `https://github.com/${githubUsername}/minchopa.github.io/issues`,
  },
} as const;

export const contactUrl = site.contact.email
  ? `mailto:${site.contact.email}`
  : site.contact.issuesUrl;

export const contactLabel = site.contact.email ? '이메일 문의' : 'GitHub Issues';
