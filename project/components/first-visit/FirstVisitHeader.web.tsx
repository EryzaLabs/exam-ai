import React from 'react';
import { StudyHeader } from '../web/StudyHeader';

export default function FirstVisitHeader(props: {
  showChangeExam?: boolean;
  onChangeExam?: () => void;
  examName?: string;
}) {
  return <StudyHeader guest {...props} />;
}
