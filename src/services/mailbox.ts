import type { AppState, TeacherInboxThread, FriendContact, PeerMessage } from '../types';

export type MailChange =
  | { kind: 'read'; channel: 'teacher' | 'friend' | 'room'; id: string; last?: string }
  | { kind: 'request'; id: string; accept: boolean }
  | { kind: 'room'; id: string; text: string }
  | { kind: 'student'; id: string; text: string }
  | { kind: 'teacher'; ids: string[]; text: string; classId?: string; task?: string }
  | { kind: 'reply'; id: string; text: string };
export type MailDispatch = (op: MailChange) => boolean;
export const roomKey = (classId: string) => 'tgroup-' + classId;
export const identity = (s: AppState, teacher: boolean) => (teacher ? 'teacher' : s.currentStudentId);
const stamp = () => new Date().toTimeString().slice(0, 5);

// One state write for all recipients. No group broadcast is converted into a private reply.
export function applyMail(s: AppState, teacher: boolean, op: MailChange): AppState {
  const me = identity(s, teacher);
  const id = 'desk-' + (crypto.randomUUID?.() ?? Date.now() + '-' + Math.random()),
    time = stamp();
  if (op.kind === 'request') {
    if (teacher) return s;
    const req = s.friendRequests.find((x) => x.id === op.id && x.status === 'pending');
    if (!req) return s;
    const friend: FriendContact = {
      id: 'accepted-' + req.id,
      name: req.name,
      role: 'classmate',
      online: false,
      subtitle: req.major,
      unread: 0,
      messages: [],
    };
    return {
      ...s,
      friendRequests: s.friendRequests.map((x) =>
        x === req ? { ...x, status: op.accept ? 'accepted' : 'ignored' } : x
      ),
      friends: op.accept ? [...s.friends, friend] : s.friends,
    };
  }
  if (op.kind === 'read') {
    if (op.channel === 'room')
      return op.last ? { ...s, lastSeen: { ...s.lastSeen, [me + ':' + op.id]: op.last } } : s;
    if (teacher && op.channel === 'teacher')
      return {
        ...s,
        teacherInbox: s.teacherInbox.map((t) =>
          t.id === op.id && t.messages.at(-1)?.id === op.last ? { ...t, unread: 0 } : t
        ),
      };
    if (!teacher && op.channel === 'friend')
      return {
        ...s,
        friends: s.friends.map((t) =>
          t.id === op.id && t.messages.at(-1)?.id === op.last ? { ...t, unread: 0 } : t
        ),
      };
    return s;
  }
  const text = op.text.trim();
  if (!text) return s;
  const current = s.students.find((x) => x.id === s.currentStudentId);
  if (op.kind === 'room') {
    const allowed = teacher
      ? s.classes.some((c) => roomKey(c.id) === op.id)
      : current && [roomKey(current.classId), 'conv-course-group', 'conv-lab-group'].includes(op.id);
    if (!allowed) return s;
    const entry = { id, time, text, senderId: me, name: teacher ? s.opsConfig.teacherName : current!.name };
    return {
      ...s,
      roomMessages: { ...s.roomMessages, [op.id]: [...(s.roomMessages?.[op.id] || []), entry] },
    };
  }
  if (!teacher && op.kind === 'student') {
    const friend = s.friends.find((x) => x.id === op.id);
    if (!friend || !current) return s;
    const outgoing: PeerMessage = { id, sender: 'me', text, time };
    const next = {
      ...s,
      friends: s.friends.map((f) =>
        f === friend ? { ...f, unread: 0, messages: [...f.messages, outgoing] } : f
      ),
    };
    if (friend.role !== 'teacher') return next;
    const thread = s.teacherInbox.find((t) => t.studentId === current.id && t.peerRole === 'student');
    const target: TeacherInboxThread = thread || {
      id: 'ti-' + current.id,
      studentId: current.id,
      studentName: current.name,
      major: current.major,
      peerRole: 'student',
      messages: [],
      unread: 0,
      unreplied: false,
    };
    const incoming: TeacherInboxThread = {
      ...target,
      unread: target.unread + 1,
      unreplied: true,
      messages: [...target.messages, { id, text, time, sender: 'student' }],
    };
    return { ...next, teacherInbox: [incoming, ...s.teacherInbox.filter((t) => t !== thread)] };
  }
  if (!teacher || (op.kind !== 'teacher' && op.kind !== 'reply')) return s;
  const targets: TeacherInboxThread[] = [];
  if (op.kind === 'reply') {
    const thread = s.teacherInbox.find((t) => t.id === op.id);
    if (!thread) return s;
    targets.push(thread);
  } else {
    const task = op.task
      ? s.taskPackages.find((t) => t.id === op.task && t.classId === op.classId)
      : undefined;
    if (op.task && !task) return s;
    for (const key of new Set(op.ids)) {
      const who = s.students.find((x) => x.id === key && (!op.classId || op.classId === x.classId));
      if (!who || task?.classSubmissions?.some((sub) => sub.studentId === key)) return s;
      targets.push(
        s.teacherInbox.find((t) => t.studentId === key && t.peerRole === 'student') || {
          id: 'ti-' + key,
          studentId: key,
          studentName: who.name,
          major: who.major,
          peerRole: 'student',
          messages: [],
          unread: 0,
          unreplied: false,
        }
      );
    }
  }
  if (!targets.length) return s;
  const threads = targets.map((t): TeacherInboxThread => ({
    ...t,
    unread: 0,
    unreplied: false,
    messages: [...t.messages, { id: id + '-' + t.id, text, time, sender: 'teacher' }],
  }));
  const forStudent = targets.some((t) => t.peerRole === 'student' && t.studentId === s.currentStudentId);
  return {
    ...s,
    teacherInbox: [...threads, ...s.teacherInbox.filter((t) => !targets.includes(t))],
    friends: forStudent
      ? s.friends.map((f) =>
          f.role === 'teacher'
            ? { ...f, unread: f.unread + 1, messages: [...f.messages, { id, sender: 'peer', text, time }] }
            : f
        )
      : s.friends,
  };
}

export function roomFeed(s: AppState, key: string, teacher: boolean) {
  const me = identity(s, teacher),
    log = s.roomMessages?.[key] || [],
    last = log.at(-1);
  return {
    messages: log.map((m): PeerMessage => ({
      id: m.id,
      text: m.senderId === me ? m.text : m.name + '：' + m.text,
      time: m.time,
      sender: m.senderId === me ? 'me' : 'peer',
    })),
    unread: !!last && last.senderId !== me && s.lastSeen?.[me + ':' + key] !== last.id,
  };
}
