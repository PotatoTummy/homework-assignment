export type Role = 'admin' | 'teacher' | 'student';
export type HomeworkStatus = 'NOT_STARTED' | 'DONE' | 'OVERDUE';

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  instituteId: string;
  instituteName: string;
  classId: string | null;
}

export interface AuthPayload {
  accessToken: string;
  expiresIn: number;
  user: User;
}

export interface PageMeta {
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface ClassSummary {
  id: string;
  name: string;
  instituteId: string;
  teacherId: string;
  teacherName: string;
  studentCount: number;
}

export interface QuestionSummary {
  id: string;
  subject: string;
  prompt: string;
  choices: string[];
}

export interface HomeworkSummary {
  id: string;
  title: string;
  classId: string;
  className: string;
  teacherId: string;
  teacherName: string;
  dueAt: string;
  createdAt: string;
  totalQuestions: number;
  totalStudents: number;
  completedStudents: number;
  completionPercent: number;
}

export interface StudentHomeworkItem {
  id: string;
  title: string;
  classId: string;
  className: string;
  dueAt: string;
  createdAt: string;
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  scorePercent: number;
  status: HomeworkStatus;
}

export interface HomeworkDetailQuestion {
  id: string;
  subject: string;
  prompt: string;
  choices: string[];
  correctAnswer: string | null;
  position: number;
  attempt: {
    id: string;
    correct: boolean;
    answeredAt: string;
  } | null;
}

export interface HomeworkDetail {
  id: string;
  title: string;
  classId: string;
  className: string;
  dueAt: string;
  createdAt: string;
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  scorePercent: number;
  status: HomeworkStatus;
  questions: HomeworkDetailQuestion[];
}

export interface StudentResultRow {
  studentId: string;
  studentName: string;
  studentEmail: string;
  questionsAnswered: number;
  correctAnswers: number;
  totalQuestions: number;
  scorePercent: number;
  status: HomeworkStatus;
}

export interface HomeworkResultsPage extends PageMeta {
  homework: HomeworkSummary;
  items: StudentResultRow[];
}

export interface PageResponse<T> extends PageMeta {
  items: T[];
}
