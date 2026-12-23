import { and, eq } from 'drizzle-orm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDb, type Database } from './index.js';
import {
  attempts,
  classes,
  homework,
  homeworkQuestions,
  institutes,
  questions,
  users,
} from './schema.js';
import { hashPassword } from '../auth/password.js';
import { env } from '../config/env.js';

export const DEMO_PASSWORD = 'Password123!';

interface SeedInstituteSpec {
  name: string;
  slug: string;
  domain: string;
  classNames: [string, string];
  teacherNames: [string, string];
  adminName: string;
  studentPrefix: string;
  questions: Array<{ subject: string; prompt: string; choices: string[]; correctAnswer: string }>;
}

const INSTITUTE_SPECS: SeedInstituteSpec[] = [
  {
    name: 'Northstar Academy',
    slug: 'northstar-academy',
    domain: 'northstar.edu',
    adminName: 'Elena Vance',
    teacherNames: ['Marcus Chen', 'Priya Patel'],
    classNames: ['Grade 5 - Alpha', 'Grade 6 - Beta'],
    studentPrefix: 'alpha',
    questions: [
      { subject: 'Math', prompt: 'What is 12 × 8?', choices: ['84', '96', '104', '88'], correctAnswer: '96' },
      { subject: 'Math', prompt: 'What is 144 ÷ 12?', choices: ['10', '11', '12', '14'], correctAnswer: '12' },
      { subject: 'Math', prompt: 'Which fraction equals 0.75?', choices: ['1/2', '2/3', '3/4', '4/5'], correctAnswer: '3/4' },
      { subject: 'Math', prompt: 'What is the perimeter of a square with side 7 cm?', choices: ['14 cm', '21 cm', '28 cm', '49 cm'], correctAnswer: '28 cm' },
      { subject: 'Math', prompt: 'What is 25% of 200?', choices: ['25', '40', '50', '75'], correctAnswer: '50' },
      { subject: 'Math', prompt: 'What is the next prime number after 13?', choices: ['15', '17', '19', '21'], correctAnswer: '17' },
      { subject: 'Math', prompt: 'Solve: 3x + 5 = 20. What is x?', choices: ['3', '4', '5', '6'], correctAnswer: '5' },
      { subject: 'Math', prompt: 'What is the area of a rectangle 9 m by 6 m?', choices: ['15 m²', '30 m²', '54 m²', '60 m²'], correctAnswer: '54 m²' },
      { subject: 'Math', prompt: 'What is 7² − 9?', choices: ['32', '40', '42', '58'], correctAnswer: '40' },
      { subject: 'Math', prompt: 'How many degrees are in a right angle?', choices: ['45°', '90°', '120°', '180°'], correctAnswer: '90°' },
      { subject: 'Science', prompt: 'Which planet is known as the Red Planet?', choices: ['Venus', 'Mars', 'Jupiter', 'Saturn'], correctAnswer: 'Mars' },
      { subject: 'Science', prompt: 'What gas do plants absorb during photosynthesis?', choices: ['Oxygen', 'Nitrogen', 'Carbon Dioxide', 'Hydrogen'], correctAnswer: 'Carbon Dioxide' },
      { subject: 'Science', prompt: 'What is the boiling point of water at sea level?', choices: ['90°C', '100°C', '110°C', '120°C'], correctAnswer: '100°C' },
      { subject: 'Science', prompt: 'Which organ pumps blood through the human body?', choices: ['Lungs', 'Liver', 'Heart', 'Brain'], correctAnswer: 'Heart' },
      { subject: 'Science', prompt: 'What force pulls objects toward Earth?', choices: ['Friction', 'Magnetism', 'Gravity', 'Inertia'], correctAnswer: 'Gravity' },
      { subject: 'Science', prompt: 'How many bones are in an adult human body?', choices: ['196', '206', '216', '226'], correctAnswer: '206' },
      { subject: 'Science', prompt: 'Which state of matter has a definite volume but no fixed shape?', choices: ['Solid', 'Liquid', 'Gas', 'Plasma'], correctAnswer: 'Liquid' },
      { subject: 'Science', prompt: 'What is the chemical symbol for gold?', choices: ['Ag', 'Gd', 'Au', 'Go'], correctAnswer: 'Au' },
      { subject: 'Science', prompt: 'Which part of a plant anchors it in the soil?', choices: ['Stem', 'Leaf', 'Root', 'Petal'], correctAnswer: 'Root' },
      { subject: 'Science', prompt: 'What star is at the center of our solar system?', choices: ['Polaris', 'Sirius', 'The Sun', 'Alpha Centauri'], correctAnswer: 'The Sun' },
    ],
  },
  {
    name: 'Riverbend School',
    slug: 'riverbend-school',
    domain: 'riverbend.edu',
    adminName: 'David Morales',
    teacherNames: ['Hannah Brooks', 'Liam OConnor'],
    classNames: ['Grade 5 - River', 'Grade 6 - Crest'],
    studentPrefix: 'river',
    questions: [
      { subject: 'Math', prompt: 'What is 15 × 6?', choices: ['75', '80', '90', '96'], correctAnswer: '90' },
      { subject: 'Math', prompt: 'What is 120 ÷ 8?', choices: ['12', '14', '15', '16'], correctAnswer: '15' },
      { subject: 'Math', prompt: 'Which decimal equals 1/5?', choices: ['0.1', '0.2', '0.25', '0.5'], correctAnswer: '0.2' },
      { subject: 'Math', prompt: 'What is the sum of angles in a triangle?', choices: ['90°', '180°', '270°', '360°'], correctAnswer: '180°' },
      { subject: 'Math', prompt: 'What is 10% of 350?', choices: ['3.5', '35', '50', '70'], correctAnswer: '35' },
      { subject: 'Math', prompt: 'Which number is divisible by 9?', choices: ['234', '235', '236', '237'], correctAnswer: '234' },
      { subject: 'Math', prompt: 'Solve: 2x − 4 = 10. What is x?', choices: ['5', '6', '7', '8'], correctAnswer: '7' },
      { subject: 'Math', prompt: 'What is the area of a triangle with base 8 and height 5?', choices: ['13', '20', '30', '40'], correctAnswer: '20' },
      { subject: 'Math', prompt: 'What is 6³?', choices: ['36', '108', '216', '256'], correctAnswer: '216' },
      { subject: 'Math', prompt: 'How many sides does a hexagon have?', choices: ['5', '6', '7', '8'], correctAnswer: '6' },
      { subject: 'Geography', prompt: 'Which is the largest ocean on Earth?', choices: ['Atlantic', 'Indian', 'Arctic', 'Pacific'], correctAnswer: 'Pacific' },
      { subject: 'Geography', prompt: 'What is the capital of Japan?', choices: ['Osaka', 'Kyoto', 'Tokyo', 'Nagoya'], correctAnswer: 'Tokyo' },
      { subject: 'Geography', prompt: 'Which continent is the Sahara Desert located in?', choices: ['Asia', 'Africa', 'Australia', 'South America'], correctAnswer: 'Africa' },
      { subject: 'Geography', prompt: 'Which river flows through Egypt?', choices: ['Amazon', 'Nile', 'Danube', 'Thames'], correctAnswer: 'Nile' },
      { subject: 'Geography', prompt: 'How many continents are there on Earth?', choices: ['5', '6', '7', '8'], correctAnswer: '7' },
      { subject: 'Geography', prompt: 'What is the longest mountain range on land?', choices: ['Alps', 'Rockies', 'Himalayas', 'Andes'], correctAnswer: 'Andes' },
      { subject: 'Geography', prompt: 'Which country is famous for fjords and Oslo?', choices: ['Sweden', 'Norway', 'Denmark', 'Finland'], correctAnswer: 'Norway' },
      { subject: 'Geography', prompt: 'What is the capital of Canada?', choices: ['Toronto', 'Vancouver', 'Ottawa', 'Montreal'], correctAnswer: 'Ottawa' },
      { subject: 'Geography', prompt: 'Which line divides Earth into Northern and Southern Hemispheres?', choices: ['Prime Meridian', 'Equator', 'Tropic of Cancer', 'Arctic Circle'], correctAnswer: 'Equator' },
      { subject: 'Geography', prompt: 'Which ocean lies between Europe and North America?', choices: ['Pacific', 'Indian', 'Atlantic', 'Southern'], correctAnswer: 'Atlantic' },
    ],
  },
];

async function upsertHomework(
  db: Database,
  params: {
    instituteId: string;
    classId: string;
    createdBy: string;
    title: string;
    dueAt: Date;
    createdAt: Date;
    questionIds: string[];
  },
) {
  const existing = await db
    .select()
    .from(homework)
    .where(and(eq(homework.classId, params.classId), eq(homework.title, params.title)))
    .limit(1);

  if (existing.length > 0) {
    return existing[0];
  }

  const [created] = await db
    .insert(homework)
    .values({
      instituteId: params.instituteId,
      classId: params.classId,
      createdBy: params.createdBy,
      title: params.title,
      dueAt: params.dueAt,
      createdAt: params.createdAt,
    })
    .returning();

  if (params.questionIds.length > 0) {
    await db
      .insert(homeworkQuestions)
      .values(
        params.questionIds.map((questionId, index) => ({
          homeworkId: created.id,
          questionId,
          position: index + 1,
        })),
      )
      .onConflictDoNothing();
  }

  return created;
}

export async function seedDatabase(db: Database) {
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;

  for (const spec of INSTITUTE_SPECS) {
    // 1. Institute (idempotent by slug)
    let [institute] = await db
      .select()
      .from(institutes)
      .where(eq(institutes.slug, spec.slug))
      .limit(1);

    if (!institute) {
      [institute] = await db
        .insert(institutes)
        .values({ name: spec.name, slug: spec.slug })
        .returning();
    }

    // 2. Admin
    const adminEmail = `admin@${spec.domain}`;
    let [admin] = await db.select().from(users).where(eq(users.email, adminEmail)).limit(1);
    if (!admin) {
      [admin] = await db
        .insert(users)
        .values({
          instituteId: institute.id,
          email: adminEmail,
          passwordHash,
          name: spec.adminName,
          role: 'admin',
        })
        .returning();
    }

    // 3. Teachers (2 per institute)
    const teacherRows = [];
    for (let i = 0; i < spec.teacherNames.length; i++) {
      const email = `teacher${i + 1}@${spec.domain}`;
      let [teacher] = await db.select().from(users).where(eq(users.email, email)).limit(1);
      if (!teacher) {
        [teacher] = await db
          .insert(users)
          .values({
            instituteId: institute.id,
            email,
            passwordHash,
            name: spec.teacherNames[i],
            role: 'teacher',
          })
          .returning();
      }
      teacherRows.push(teacher);
    }

    // 4. Classes (2 per institute, 1 teacher per class)
    const classRows = [];
    for (let i = 0; i < spec.classNames.length; i++) {
      const name = spec.classNames[i];
      let [cls] = await db
        .select()
        .from(classes)
        .where(and(eq(classes.instituteId, institute.id), eq(classes.name, name)))
        .limit(1);
      if (!cls) {
        [cls] = await db
          .insert(classes)
          .values({
            instituteId: institute.id,
            teacherId: teacherRows[i].id,
            name,
          })
          .returning();
      }
      classRows.push(cls);
    }

    // 5. Students (5 per class = 10 per institute)
    const studentsByClass: string[][] = [[], []];
    for (let c = 0; c < classRows.length; c++) {
      for (let s = 1; s <= 5; s++) {
        const email = `student${c + 1}.${s}@${spec.domain}`;
        let [student] = await db.select().from(users).where(eq(users.email, email)).limit(1);
        if (!student) {
          [student] = await db
            .insert(users)
            .values({
              instituteId: institute.id,
              classId: classRows[c].id,
              email,
              passwordHash,
              name: `${spec.studentPrefix === 'alpha' ? 'NS' : 'RB'} Student ${c + 1}-${s}`,
              role: 'student',
            })
            .returning();
        }
        studentsByClass[c].push(student.id);
      }
    }

    // 6. Questions (20 per institute)
    const questionRows = [];
    for (const q of spec.questions) {
      let [existingQ] = await db
        .select()
        .from(questions)
        .where(and(eq(questions.instituteId, institute.id), eq(questions.prompt, q.prompt)))
        .limit(1);
      if (!existingQ) {
        [existingQ] = await db
          .insert(questions)
          .values({
            instituteId: institute.id,
            subject: q.subject,
            prompt: q.prompt,
            choices: q.choices,
            correctAnswer: q.correctAnswer,
          })
          .returning();
      }
      questionRows.push(existingQ);
    }

    // 7. Sample homework & attempts so dashboards are immediately informative
    const hw1 = await upsertHomework(db, {
      instituteId: institute.id,
      classId: classRows[0].id,
      createdBy: teacherRows[0].id,
      title: `${spec.slug === 'northstar-academy' ? 'Fractions & Algebra' : 'Numbers & Geometry'} Practice`,
      dueAt: new Date(now + 5 * day),
      createdAt: new Date(now - 2 * day),
      questionIds: questionRows.slice(0, 5).map((q) => q.id),
    });

    await upsertHomework(db, {
      instituteId: institute.id,
      classId: classRows[0].id,
      createdBy: teacherRows[0].id,
      title: `${spec.slug === 'northstar-academy' ? 'Solar System' : 'World Capitals'} Quick Quiz`,
      dueAt: new Date(now - 1 * day), // overdue for anyone who hasn't finished
      createdAt: new Date(now - 6 * day),
      questionIds: questionRows.slice(10, 14).map((q) => q.id),
    });

    await upsertHomework(db, {
      instituteId: institute.id,
      classId: classRows[1].id,
      createdBy: teacherRows[1].id,
      title: `Class 2 Warmup Set`,
      dueAt: new Date(now + 7 * day),
      createdAt: new Date(now - 1 * day),
      questionIds: questionRows.slice(5, 10).map((q) => q.id),
    });

    // Give first two students in class 1 completed attempts on hw1, third partial
    const hw1Questions = questionRows.slice(0, 5);
    const class1Students = studentsByClass[0];
    for (let qi = 0; qi < hw1Questions.length; qi++) {
      await db
        .insert(attempts)
        .values([
          {
            homeworkId: hw1.id,
            questionId: hw1Questions[qi].id,
            studentId: class1Students[0],
            correct: true,
          },
          {
            homeworkId: hw1.id,
            questionId: hw1Questions[qi].id,
            studentId: class1Students[1],
            correct: qi !== 2,
          },
        ])
        .onConflictDoNothing();
    }
    for (let qi = 0; qi < 2; qi++) {
      await db
        .insert(attempts)
        .values({
          homeworkId: hw1.id,
          questionId: hw1Questions[qi].id,
          studentId: class1Students[2],
          correct: qi === 0,
        })
        .onConflictDoNothing();
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { pool, db } = createDb(env.DATABASE_URL);
  seedDatabase(db)
    .then(() => {
      console.log('Seed completed successfully. Demo password:', DEMO_PASSWORD);
      return pool.end();
    })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
