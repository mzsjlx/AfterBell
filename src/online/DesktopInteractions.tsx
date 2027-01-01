import type { ReactNode } from 'react';
import type { Panel, Tool } from './Interactions';
import type { Navigate } from './study';
import { DesktopHand } from './DesktopHand';
import { DesktopFeedback } from './DesktopFeedback';
import { DesktopQuiz } from './DesktopQuiz';

export type DesktopToolProps = Panel & {
  choose: (tool:Tool)=>void;
  go: Navigate;
  projection: ReactNode;
};

export default function DesktopInteractions({active,...props}: DesktopToolProps & {
  active: 'hand'|'feedback'|'quiz';
}) {
  if (active==='hand') return <DesktopHand {...props}/>;
  if (active==='feedback') return <DesktopFeedback {...props}/>;
  return <DesktopQuiz {...props}/>;
}
