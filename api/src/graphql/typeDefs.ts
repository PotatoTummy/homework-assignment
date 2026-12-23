export const typeDefs = /* GraphQL */ `
  enum Role {
    admin
    teacher
    student
  }

  enum HomeworkStatus {
    NOT_STARTED
    DONE
    OVERDUE
  }

  type User {
    id: ID!
    email: String!
    name: String!
    role: Role!
    instituteId: ID!
    instituteName: String!
    classId: ID
  }

  type AuthPayload {
    accessToken: String!
    expiresIn: Int!
    user: User!
  }

  type ClassSummary {
    id: ID!
    name: String!
    instituteId: ID!
    teacherId: ID!
    teacherName: String!
    studentCount: Int!
  }

  type ClassPage {
    items: [ClassSummary!]!
    totalCount: Int!
    page: Int!
    pageSize: Int!
    totalPages: Int!
    hasNextPage: Boolean!
    hasPreviousPage: Boolean!
  }

  type QuestionSummary {
    id: ID!
    subject: String!
    prompt: String!
    choices: [String!]!
  }

  type QuestionPage {
    items: [QuestionSummary!]!
    totalCount: Int!
    page: Int!
    pageSize: Int!
    totalPages: Int!
    hasNextPage: Boolean!
    hasPreviousPage: Boolean!
  }

  type AttemptInfo {
    id: ID!
    correct: Boolean!
    answeredAt: String!
  }

  type HomeworkDetailQuestion {
    id: ID!
    subject: String!
    prompt: String!
    choices: [String!]!
    correctAnswer: String
    position: Int!
    attempt: AttemptInfo
  }

  type HomeworkDetail {
    id: ID!
    title: String!
    classId: ID!
    className: String!
    dueAt: String!
    createdAt: String!
    totalQuestions: Int!
    answeredCount: Int!
    correctCount: Int!
    scorePercent: Int!
    status: HomeworkStatus!
    questions: [HomeworkDetailQuestion!]!
  }

  type HomeworkSummary {
    id: ID!
    title: String!
    classId: ID!
    className: String!
    teacherId: ID!
    teacherName: String!
    dueAt: String!
    createdAt: String!
    totalQuestions: Int!
    totalStudents: Int!
    completedStudents: Int!
    completionPercent: Int!
  }

  type HomeworkSummaryPage {
    items: [HomeworkSummary!]!
    totalCount: Int!
    page: Int!
    pageSize: Int!
    totalPages: Int!
    hasNextPage: Boolean!
    hasPreviousPage: Boolean!
  }

  type StudentHomeworkItem {
    id: ID!
    title: String!
    classId: ID!
    className: String!
    dueAt: String!
    createdAt: String!
    totalQuestions: Int!
    answeredCount: Int!
    correctCount: Int!
    scorePercent: Int!
    status: HomeworkStatus!
  }

  type StudentHomeworkPage {
    items: [StudentHomeworkItem!]!
    totalCount: Int!
    page: Int!
    pageSize: Int!
    totalPages: Int!
    hasNextPage: Boolean!
    hasPreviousPage: Boolean!
  }

  type StudentResultRow {
    studentId: ID!
    studentName: String!
    studentEmail: String!
    questionsAnswered: Int!
    correctAnswers: Int!
    totalQuestions: Int!
    scorePercent: Int!
    status: HomeworkStatus!
  }

  type HomeworkResultsPage {
    homework: HomeworkSummary!
    items: [StudentResultRow!]!
    totalCount: Int!
    page: Int!
    pageSize: Int!
    totalPages: Int!
    hasNextPage: Boolean!
    hasPreviousPage: Boolean!
  }

  type AttemptResult {
    id: ID!
    homeworkId: ID!
    questionId: ID!
    correct: Boolean!
    answeredAt: String!
    answeredCount: Int!
    correctCount: Int!
    totalQuestions: Int!
    scorePercent: Int!
    homeworkStatus: HomeworkStatus!
  }

  type Query {
    me: User!
    classes(page: Int = 1, pageSize: Int = 20): ClassPage!
    questions(page: Int = 1, pageSize: Int = 20): QuestionPage!
    homeworkList(page: Int = 1, pageSize: Int = 10): HomeworkSummaryPage!
    homework(id: ID!): HomeworkDetail!
    myHomework(page: Int = 1, pageSize: Int = 10): StudentHomeworkPage!
    homeworkResults(homeworkId: ID!, page: Int = 1, pageSize: Int = 20): HomeworkResultsPage!
  }

  type Mutation {
    login(email: String!, password: String!): AuthPayload!
    refreshToken: AuthPayload!
    logout: Boolean!
    createHomework(
      classId: ID!
      title: String!
      dueAt: String!
      questionIds: [ID!]!
    ): HomeworkSummary!
    submitAttempt(
      homeworkId: ID!
      questionId: ID!
      correct: Boolean!
    ): AttemptResult!
  }
`;
