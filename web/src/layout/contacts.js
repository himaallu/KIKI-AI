// Sample contacts so the chat list looks like a real phone. They're read-only: only Kiki talks back.
// Times are relative to now, so the list always looks fresh.
export const CONTACTS = [
  {
    id: 'mummy',
    name: 'Mummy ❤️',
    initials: 'M',
    color: '#E0726E',
    minsAgo: 38,
    lastSeen: 'online',
    messages: [
      { me: false, text: 'Beta, aaj call karega?', minsAgo: 95 },
      { me: true, text: 'Haan Mummy, raat ko karta hoon', minsAgo: 90 },
      { me: false, text: 'Khana kha liya? 🍛', minsAgo: 38 },
    ],
  },
  {
    id: 'office',
    name: 'Office Team 💼',
    initials: 'OT',
    color: '#5B8DEF',
    group: true,
    minsAgo: 72,
    lastSeen: 'Rahul, Sneha, Vikram, You',
    messages: [
      { me: false, who: 'Sneha', text: 'Client deck is ready, sharing in a bit', minsAgo: 180 },
      { me: true, text: 'Great, thanks!', minsAgo: 170 },
      { me: false, who: 'Rahul', text: 'Meeting moved to 11 tomorrow', minsAgo: 72 },
    ],
  },
  {
    id: 'priya',
    name: 'Priya Didi',
    initials: 'P',
    color: '#B57EDC',
    minsAgo: 160,
    lastSeen: 'last seen today',
    voice: '0:23',
    messages: [
      { me: false, text: 'Sunday ko ghar aa rahe ho na?', minsAgo: 300 },
      { me: true, text: 'Pakka! 😄', minsAgo: 290 },
      { me: false, text: '🎤 Voice message (0:23)', minsAgo: 160 },
    ],
  },
  {
    id: 'cricket',
    name: 'Cricket Gang 🏏',
    initials: 'CG',
    color: '#2FA36B',
    group: true,
    minsAgo: 60 * 20,
    lastSeen: 'Ankit, Rohit, Sameer, You',
    messages: [
      { me: false, who: 'Rohit', text: 'Kya match tha yaar!! 🔥', minsAgo: 60 * 22 },
      { me: true, text: 'Last over was insane', minsAgo: 60 * 21 },
      { me: false, who: 'Ankit', text: 'Sunday 6 baje ground pe?', minsAgo: 60 * 20 },
    ],
  },
  {
    id: 'neha',
    name: 'Neha (College)',
    initials: 'N',
    color: '#F2A93B',
    minsAgo: 60 * 30,
    lastSeen: 'last seen yesterday',
    messages: [
      { me: false, text: 'Did you see the reunion photos?', minsAgo: 60 * 31 },
      { me: true, text: 'Yes!! Everyone looks the same 😂', minsAgo: 60 * 30.5 },
      { me: false, text: 'Haha 😂', minsAgo: 60 * 30 },
    ],
  },
  {
    id: 'landlord',
    name: 'Mr. Sharma (Flat)',
    initials: 'S',
    color: '#8A9BA8',
    minsAgo: 60 * 24 * 3,
    lastSeen: 'last seen 2 days ago',
    messages: [
      { me: true, text: 'Rent transferred for this month', minsAgo: 60 * 24 * 3 + 20 },
      { me: false, text: 'Received, thank you 👍', minsAgo: 60 * 24 * 3 },
    ],
  },
];

// A few calls with them, mixed into the Calls tab with Kiki's real calls.
export const CONTACT_CALLS = [
  { id: 'c1', contact: 'mummy', minsAgo: 60 * 26, kind: 'outgoing', duration: '12 min' },
  { id: 'c2', contact: 'priya', minsAgo: 60 * 50, kind: 'missed' },
  { id: 'c3', contact: 'office', minsAgo: 60 * 75, kind: 'incoming', duration: '34 min' },
];

export const agoToIso = (minsAgo) => new Date(Date.now() - minsAgo * 60000).toISOString();
export const contactById = (id) => CONTACTS.find((c) => c.id === id);
