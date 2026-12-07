import type { TopicMasteryMap } from '../lib/identity';

export interface SpatialPillar {
  index: string;
  kicker: string;
  title: string;
  description: string;
  formula: string;
}

export const SPATIAL_PILLARS: readonly SpatialPillar[] = [
  {
    index: '01',
    kicker: 'PREREQUISITE',
    title: 'Ascending Sorted Input',
    description:
      'Values must increase from index 0 to n - 1 so a single midpoint comparison guarantees which half cannot contain the target.',
    formula: 'A[0] < A[1] < ... < A[n - 1]',
  },
  {
    index: '02',
    kicker: 'MIDPOINT',
    title: 'Zero-Based Middle Index',
    description:
      'Inspect the integer middle index of the active [low, high] range first—never scanning sequentially from index 0.',
    formula: 'mid = floor((low + high) / 2)',
  },
  {
    index: '03',
    kicker: 'HALVING',
    title: 'Strict Range Elimination',
    description:
      'When Array[mid] < target set low = mid + 1; when Array[mid] > target set high = mid - 1 to exclude mid and discard half.',
    formula: 'low = mid + 1 | high = mid - 1',
  },
  {
    index: '04',
    kicker: 'EFFICIENCY',
    title: 'Logarithmic Convergence',
    description:
      'Cutting the candidate interval in half each step locates target 31 across 9 sorted elements in exactly 3 inspections.',
    formula: 'Time O(log n) · Space O(1)',
  },
];

export const CONCEPT_CARD_POINTS = [
  'The input must be sorted in ascending order.',
  'Array indexing starts from zero.',
  'Each iteration eliminates approximately half of the remaining search range.',
  'Time complexity is O(log n) in the worst and average cases.',
  'Auxiliary space for the iterative approach is O(1); recursive call stack takes O(log n).',
  'Using mid = low + floor((high - low) / 2) prevents 32-bit signed integer overflow.',
] as const;

export const CONCEPT_ALGORITHM_STEPS = [
  { num: '01', text: 'Initialise low to the first index (0) and high to the last index (n - 1).' },
  { num: '02', text: 'Calculate the middle index: mid = floor((low + high) / 2).' },
  {
    num: '03',
    text: 'Compare Array[mid] with target: if equal, found; if Array[mid] < target, set low = mid + 1; if Array[mid] > target, set high = mid - 1.',
  },
  { num: '04', text: 'Repeat while low <= high.' },
  { num: '05', text: 'If low > high, the target is not present in the array.' },
] as const;

export interface FlashcardItem {
  id: string;
  tag: string;
  formula: string;
  question: string;
  answer: string;
}

export const FLASHCARDS: readonly FlashcardItem[] = [
  {
    id: 'fc-1',
    tag: 'Prerequisite',
    formula: 'A[0] < A[1] < ... < A[n - 1]',
    question: 'Why must the input array be sorted in ascending order for Binary Search to work?',
    answer:
      'Sorting guarantees that every element left of mid is smaller and every element right of mid is larger. Without monotonic order, comparing Array[mid] with target cannot safely eliminate either half.',
  },
  {
    id: 'fc-2',
    tag: 'Boundary Update',
    formula: 'low = mid + 1 | high = mid - 1',
    question: 'Why do we assign low = mid + 1 or high = mid - 1 instead of setting them equal to mid?',
    answer:
      'Array[mid] was already compared and did not match target. Excluding mid shrinks the search window strictly on every iteration and prevents infinite loops when low and high converge.',
  },
  {
    id: 'fc-3',
    tag: 'Loop Condition',
    formula: 'while (low <= high)',
    question: 'Why must the loop condition be while (low <= high) rather than while (low < high)?',
    answer:
      'When low == high, one unchecked candidate remains (as in Iteration 3 where low = 5, high = 5, Array[5] = 31). Using low < high would exit early and miss that element.',
  },
  {
    id: 'fc-4',
    tag: 'Binary vs Linear',
    formula: '20 checks vs 1,000,000 checks',
    question: 'How does Binary Search compare with Linear Search on 1,000,000 sorted elements?',
    answer:
      'Linear Search checks up to 1,000,000 items O(n). Binary Search halves the range every step and finishes in at most ceil(log2(1,000,000)) = 20 inspections O(log n).',
  },
  {
    id: 'fc-5',
    tag: 'Overflow Safety',
    formula: 'low + floor((high - low) / 2)',
    question: 'Why do senior engineers prefer mid = low + Math.floor((high - low) / 2) in C++ or Java?',
    answer:
      'In fixed-width 32-bit integers, adding low + high can overflow MAX_INT (~2.14 billion) and produce a negative index. Subtracting first keeps intermediate values safely in range.',
  },
  {
    id: 'fc-6',
    tag: 'Data Structures',
    formula: 'Array O(1) vs Linked List O(n)',
    question: 'Why cannot Binary Search achieve O(log n) time on a standard singly linked list?',
    answer:
      'Binary Search relies on O(1) random index access to jump directly to mid. Finding the middle node of a linked list requires sequential traversal taking O(n) time.',
  },
  {
    id: 'fc-7',
    tag: 'Space Complexity',
    formula: 'Iterative O(1) vs Recursive O(log n)',
    question: 'Why is iterative Binary Search more memory-efficient than recursive Binary Search?',
    answer:
      'Iterative Binary Search reuses three scalar pointers (low, high, mid) in O(1) auxiliary space, whereas recursion allocates up to O(log n) call-stack frames.',
  },
  {
    id: 'fc-8',
    tag: 'Generalization',
    formula: 'F, F, F, T, T -> first True',
    question: 'What is "Binary Search on the Answer" and when can you apply it?',
    answer:
      'Whenever a feasibility test check(x) is monotonic (False for small values, then True for all larger values), Binary Search finds the optimal boundary in O(log(range) * cost(check)).',
  },
];

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface QuizModule {
  id: string;
  topicKey: keyof TopicMasteryMap;
  topicLabel: string;
  title: string;
  difficulty: 'Foundation' | 'Intermediate' | 'Advanced';
  estimatedMinutes: number;
  questions: QuizQuestion[];
}

export const QUIZ_MODULES: readonly QuizModule[] = [
  {
    id: 'quiz-binary-foundations',
    topicKey: 'binary-search',
    topicLabel: 'Binary Search',
    title: 'Binary Search Mechanics & Trace',
    difficulty: 'Foundation',
    estimatedMinutes: 3,
    questions: [
      {
        id: 'bf-1',
        question: 'On sorted array [3, 8, 12, 17, 23, 31, 38, 42, 56] with target 31, what is mid in Iteration 1?',
        options: ['mid = 4 (value 23)', 'mid = 5 (value 31)', 'mid = 3 (value 17)', 'mid = 6 (value 38)'],
        correctIndex: 0,
        explanation: 'With low = 0 and high = 8, mid = floor((0 + 8) / 2) = 4, where Array[4] = 23.',
      },
      {
        id: 'bf-2',
        question: 'After seeing Array[4] = 23 < 31, how do low and high update?',
        options: ['low = 4, high = 8', 'low = 5, high = 8', 'low = 0, high = 3', 'low = 5, high = 7'],
        correctIndex: 1,
        explanation: 'Since 23 < 31, we discard indices 0..4 and set low = mid + 1 = 5 while high stays 8.',
      },
      {
        id: 'bf-3',
        question: 'When does iterative Binary Search stop if the target is absent?',
        options: ['When mid == 0', 'When low == high', 'When low > high', 'After n / 2 iterations'],
        correctIndex: 2,
        explanation: 'The loop continues while low <= high. Crossing to low > high proves zero candidates remain.',
      },
      {
        id: 'bf-4',
        question: 'What is the auxiliary space complexity of iterative Binary Search?',
        options: ['O(n)', 'O(log n)', 'O(1)', 'O(n log n)'],
        correctIndex: 2,
        explanation: 'Iterative Binary Search only maintains three scalar pointers (low, high, mid), requiring O(1) space.',
      },
    ],
  },
  {
    id: 'quiz-linear-vs-binary',
    topicKey: 'linear-search',
    topicLabel: 'Linear Search',
    title: 'Linear Search vs Binary Search Strategy',
    difficulty: 'Foundation',
    estimatedMinutes: 3,
    questions: [
      {
        id: 'lb-1',
        question: 'When is Linear Search strictly better than sorting + Binary Search?',
        options: [
          'When performing a single lookup on an unsorted array',
          'When querying a static sorted database 10,000 times',
          'When the array has 10 million sorted integers',
          'Never—Binary Search works on unsorted arrays too',
        ],
        correctIndex: 0,
        explanation: 'Sorting costs O(n log n), whereas a single Linear Search on an unsorted array only takes O(n).',
      },
      {
        id: 'lb-2',
        question: 'On [3, 8, 12, 17, 23, 31, 38, 42, 56], how many comparisons does Linear Search take for target 31?',
        options: ['3 comparisons', '5 comparisons', '6 comparisons', '9 comparisons'],
        correctIndex: 2,
        explanation: 'Linear Search inspects indices 0, 1, 2, 3, 4, and 5 (6 elements), compared to Binary Search’s 3.',
      },
      {
        id: 'lb-3',
        question: 'Can Binary Search run efficiently in O(log n) on a singly linked list?',
        options: [
          'Yes, pointers jump straight to mid',
          'No, reaching mid in a linked list takes O(n) traversal',
          'Only if the linked list has even length',
          'Yes, by using recursion',
        ],
        correctIndex: 1,
        explanation: 'Binary Search requires O(1) random access by index. Traversing a linked list to mid takes O(n) time.',
      },
      {
        id: 'lb-4',
        question: 'What is the best-case time complexity of Linear Search?',
        options: ['O(1) when the target is at index 0', 'O(log n)', 'O(n)', 'O(n^2)'],
        correctIndex: 0,
        explanation: 'If Array[0] equals the target, Linear Search terminates immediately in O(1) time.',
      },
    ],
  },
  {
    id: 'quiz-complexity-mastery',
    topicKey: 'complexity',
    topicLabel: 'Complexity Analysis',
    title: 'Big-O, Recurrences & Overflow Safety',
    difficulty: 'Intermediate',
    estimatedMinutes: 4,
    questions: [
      {
        id: 'cm-1',
        question: 'Which recurrence relation accurately models Binary Search?',
        options: ['T(n) = 2T(n/2) + O(1)', 'T(n) = T(n/2) + O(1)', 'T(n) = T(n-1) + O(1)', 'T(n) = 2T(n/2) + O(n)'],
        correctIndex: 1,
        explanation: 'Binary Search solves one subproblem of half size with O(1) comparison work: T(n) = T(n/2) + O(1) = O(log n).',
      },
      {
        id: 'cm-2',
        question: 'If an array doubles in size from 1,024 to 2,048 elements, how many EXTRA worst-case Binary Search steps are needed?',
        options: ['Double the steps', '10 extra steps', 'Just 1 extra step', '512 extra steps'],
        correctIndex: 2,
        explanation: 'Doubling n adds only 1 to log2(n) because the very first midpoint comparison halves 2,048 back down to 1,024.',
      },
      {
        id: 'cm-3',
        question: 'What is the space complexity of RECURSIVE Binary Search?',
        options: ['O(1)', 'O(log n) due to call stack frames', 'O(n)', 'O(n log n)'],
        correctIndex: 1,
        explanation: 'Each recursive halving pushes a frame onto the call stack up to depth O(log n).',
      },
      {
        id: 'cm-4',
        question: 'Which expression safely computes midpoint without signed integer overflow?',
        options: ['(low + high) / 2', 'low + Math.floor((high - low) / 2)', 'high - low / 2', '(low * high) / 2'],
        correctIndex: 1,
        explanation: 'Computing (high - low) first ensures the intermediate value never exceeds high.',
      },
    ],
  },
  {
    id: 'quiz-divide-conquer',
    topicKey: 'divide-conquer',
    topicLabel: 'Divide & Conquer',
    title: 'Binary Search on Answer & Holistic DSA',
    difficulty: 'Advanced',
    estimatedMinutes: 4,
    questions: [
      {
        id: 'dc-1',
        question: 'What property allows "Binary Search on the Answer" (like minimizing ship capacity or Koko eating bananas)?',
        options: [
          'The input array must have prime numbers',
          'A monotonic predicate (False, False, ..., True, True)',
          'Every element must be positive',
          'A hash table must be precomputed',
        ],
        correctIndex: 1,
        explanation: 'Binary Search generalizes to any monotonic boolean condition where feasibility flips once from False to True.',
      },
      {
        id: 'dc-2',
        question: 'How do Binary Search Trees (BSTs) relate to Binary Search on arrays?',
        options: [
          'A balanced BST mirrors Binary Search decisions with O(log n) search plus dynamic O(log n) inserts',
          'BSTs always run in O(1)',
          'Arrays support O(log n) insertions in the middle',
          'They have no algorithmic connection',
        ],
        correctIndex: 0,
        explanation: 'Comparing a node key in a balanced BST eliminates an entire left or right subtree, just like array halving.',
      },
      {
        id: 'dc-3',
        question: 'In a sorted array with duplicates, how do you find the FIRST occurrence of target?',
        options: [
          'Stop as soon as Array[mid] == target',
          'Record mid as candidate and continue searching left with high = mid - 1',
          'Continue searching right with low = mid + 1',
          'Switch to Bubble Sort',
        ],
        correctIndex: 1,
        explanation: 'Saving ans = mid and moving high = mid - 1 guarantees discovering any earlier occurrence in O(log n).',
      },
      {
        id: 'dc-4',
        question: 'Which sorting algorithm uses Divide & Conquer with recurrence T(n) = 2T(n/2) + O(n)?',
        options: ['Insertion Sort', 'Selection Sort', 'Merge Sort', 'Bubble Sort'],
        correctIndex: 2,
        explanation: 'Merge Sort splits into two halves and merges in linear time, achieving guaranteed O(n log n) time.',
      },
    ],
  },
  {
    id: 'quiz-sorting-two-pointers',
    topicKey: 'divide-conquer',
    topicLabel: 'Sorting & Two Pointers',
    title: 'Merge Sort, Quick Sort & Two Pointers',
    difficulty: 'Intermediate',
    estimatedMinutes: 4,
    questions: [
      {
        id: 'st-1',
        question: 'What is the worst-case time complexity of Quick Sort when choosing an already-sorted endpoint as pivot?',
        options: ['O(n)', 'O(n log n)', 'O(n^2)', 'O(log n)'],
        correctIndex: 2,
        explanation: 'Unbalanced partitions of sizes 0 and n-1 create n levels of linear partitioning, degrading Quick Sort to O(n^2).',
      },
      {
        id: 'st-2',
        question: 'Why is Merge Sort preferred over Quick Sort when stability is required?',
        options: [
          'Merge Sort preserves the relative order of equal elements during merging',
          'Merge Sort uses O(1) extra memory on arrays',
          'Quick Sort cannot sort negative integers',
          'Merge Sort runs in O(n) time on all inputs',
        ],
        correctIndex: 0,
        explanation: 'Taking the left-half element first on ties guarantees equal keys retain their original ordering.',
      },
      {
        id: 'st-3',
        question: 'On a sorted array, how do converging Two Pointers find a pair summing to target S in O(n)?',
        options: [
          'Check every nested pair (i, j)',
          'Start left = 0, right = n-1; move left++ if sum < S, or right-- if sum > S',
          'Always move both pointers inward on every iteration',
          'Sort the array again after every comparison',
        ],
        correctIndex: 1,
        explanation: 'Sorted order guarantees increasing left increases the sum and decreasing right lowers it, scanning each index at most once.',
      },
      {
        id: 'st-4',
        question: 'What auxiliary space does standard top-down Merge Sort require for sorting an array of size n?',
        options: ['O(1)', 'O(log n)', 'O(n)', 'O(n^2)'],
        correctIndex: 2,
        explanation: 'Merging two sorted subarrays requires a temporary buffer proportional to n elements.',
      },
    ],
  },
  {
    id: 'quiz-trees-rotated-bounds',
    topicKey: 'trees-graphs',
    topicLabel: 'Trees & Edge Bounds',
    title: 'Rotated Arrays, Bounds & Balanced Trees',
    difficulty: 'Advanced',
    estimatedMinutes: 5,
    questions: [
      {
        id: 'tr-1',
        question: 'In a rotated sorted array with distinct elements, what invariant holds at every Binary Search midpoint?',
        options: [
          'Both halves are completely unsorted',
          'At least one half ([low..mid] or [mid..high]) is strictly sorted',
          'The minimum element is always at index 0',
          'The pivot must always equal mid',
        ],
        correctIndex: 1,
        explanation: 'Comparing Array[low] <= Array[mid] identifies which half is sorted so you can check if target lies inside its range in O(1).',
      },
      {
        id: 'tr-2',
        question: 'In standard lower_bound(target), what condition updates high = mid instead of high = mid - 1?',
        options: [
          'Using half-open range [low, high) where Array[mid] >= target keeps mid as a valid insertion candidate',
          'Whenever Array[mid] < target',
          'Only when target is negative',
          'When searching an unsorted array',
        ],
        correctIndex: 0,
        explanation: 'In a half-open [low, high) search, keeping mid when Array[mid] >= target converges low == high at the first index >= target.',
      },
      {
        id: 'tr-3',
        question: 'Why does an unbalanced Binary Search Tree degrade from O(log n) to O(n) lookup time?',
        options: [
          'Inserting sorted keys without rotations forms a skewed linked-list chain of height n',
          'BST nodes cannot store duplicate integers',
          'Recursion automatically stops at depth 10',
          'Tree pointers require quadratic memory',
        ],
        correctIndex: 0,
        explanation: 'Self-balancing trees (AVL / Red-Black) apply rotations to maintain O(log n) height even on sorted insertions.',
      },
      {
        id: 'tr-4',
        question: 'Which traversal visits nodes of a Binary Search Tree in non-decreasing sorted order?',
        options: ['Pre-order (Root, Left, Right)', 'In-order (Left, Root, Right)', 'Post-order (Left, Right, Root)', 'Breadth-First Level Order'],
        correctIndex: 1,
        explanation: 'In-order traversal visits all smaller keys in the left subtree, then the root, then all larger keys in the right subtree.',
      },
    ],
  },
];

export interface StructuredPathNode {
  id: string;
  topicKey: keyof TopicMasteryMap;
  moduleNumber: string;
  title: string;
  subtitle: string;
  concepts: string[];
  recommendedAction: 'simulation' | 'tutor' | 'quizzes';
}

export const STRUCTURED_LEARNING_PATH: readonly StructuredPathNode[] = [
  {
    id: 'path-1',
    topicKey: 'linear-search',
    moduleNumber: 'MODULE 01',
    title: 'Sequential Foundations & Linear Search',
    subtitle: 'Understand O(n) scanning, unsorted constraints, and sentinel optimization.',
    concepts: ['Linear Scan', 'Best vs Worst Case', 'Unsorted Data Trade-offs'],
    recommendedAction: 'tutor',
  },
  {
    id: 'path-2',
    topicKey: 'binary-search',
    moduleNumber: 'MODULE 02',
    title: 'Binary Search & Logarithmic Halving',
    subtitle: 'Master sorted-range invariants, midpoint math, and 3D boundary elimination.',
    concepts: ['low / mid / high Pointers', 'floor((low+high)/2)', 'O(log n) Convergence'],
    recommendedAction: 'simulation',
  },
  {
    id: 'path-3',
    topicKey: 'complexity',
    moduleNumber: 'MODULE 03',
    title: 'Asymptotic Complexity & Overflow Safety',
    subtitle: 'Analyze recurrences, call-stack space O(log n) vs iterative O(1), and safe midpoints.',
    concepts: ['T(n) = T(n/2) + O(1)', 'Iterative vs Recursive', '32-bit Overflow Guard'],
    recommendedAction: 'quizzes',
  },
  {
    id: 'path-4',
    topicKey: 'divide-conquer',
    moduleNumber: 'MODULE 04',
    title: 'Monotonic Predicates & Divide-and-Conquer',
    subtitle: 'Extend Binary Search to lower_bound, rotated arrays, Merge Sort, and search-on-answer.',
    concepts: ['First/Last Occurrence', 'Rotated Sorted Arrays', 'Binary Search on Answer'],
    recommendedAction: 'tutor',
  },
  {
    id: 'path-5',
    topicKey: 'trees-graphs',
    moduleNumber: 'MODULE 05',
    title: 'Trees, Two Pointers & Holistic DSA',
    subtitle: 'Connect halving logic to Balanced BSTs, Heaps, Two Pointers, and Graph Traversals.',
    concepts: ['Balanced BSTs', 'Two Pointers', 'BFS / DFS & DP Bridges'],
    recommendedAction: 'tutor',
  },
];

export const HOLISTIC_STARTER_PROMPTS = [
  'Compare Linear Search vs Binary Search with a concrete dry run and Big-O table.',
  'Why does Binary Search fail on an unsorted array, and when should I prefer Linear Search instead?',
  'Explain Binary Search on a Rotated Sorted Array step by step with clean code.',
  'How do Two Pointers and Sliding Window relate to pointer movement in Binary Search?',
  'Compare Iterative vs Recursive Binary Search time and call-stack space complexity.',
  'How does a Balanced Binary Search Tree (BST) extend array Binary Search for dynamic inserts?',
] as const;

export interface BilingualCaptionCue {
  startSec: number;
  endSec: number;
  en: string;
  hi: string;
}

export interface ConceptVideoClip {
  id: string;
  youtubeId: string;
  youtubeIdHi: string;
  title: string;
  titleHi: string;
  creator: string;
  creatorHi: string;
  duration: string;
  durationSec: number;
  /** Accurate English-UI metadata describing the actual Hindi YouTube walkthrough when Hindi Video is selected. */
  titleForHindiVideo: string;
  summaryForHindiVideo: string;
  durationHi: string;
  durationSecHi: number;
  takeawaysForHindiVideo: string[];
  level: 'Quick Intuition' | 'Step-by-Step Trace' | 'Deep Foundation' | 'Strategy & Big-O';
  summary: string;
  summaryHi: string;
  takeaways: string[];
  takeawaysHi: string[];
  captions: BilingualCaptionCue[];
  checkQuestion: string;
  checkOptions: string[];
  checkCorrectIndex: number;
}

export const CONCEPT_VIDEO_CLIPS: readonly ConceptVideoClip[] = [
  {
    id: 'video:MFhxShGxHWc',
    youtubeId: 'MFhxShGxHWc',
    youtubeIdHi: 'TbbSJrY5GqQ',
    title: 'Binary Search Algorithm in 100 Seconds',
    titleHi: '100 सेकंड में Binary Search एल्गोरिथ्म',
    creator: 'Fireship',
    creatorHi: 'Apna College (Hindi)',
    duration: '2:15',
    durationSec: 135,
    titleForHindiVideo: 'Binary Search Complete Algorithm & Code Walkthrough (Hindi)',
    summaryForHindiVideo:
      'Apna College walks through Binary Search in Hindi from first principles—covering sorted preconditions, iterative vs recursive dry runs, overflow-safe midpoints, and O(log n) complexity.',
    durationHi: '23:18',
    durationSecHi: 1398,
    takeawaysForHindiVideo: [
      'Why Binary Search only works on sorted arrays with O(log n) halving',
      'Full iterative & recursive C++/Java code dry run step by step',
      'Preventing 32-bit overflow with mid = start + (end - start) / 2',
    ],
    level: 'Quick Intuition',
    summary:
      'A crisp visual primer showing why halving a sorted search space beats linear scanning exponentially as datasets scale.',
    summaryHi:
      'एक तेज़ विज़ुअल गाइड जो समझाता है कि सॉर्टेड डेटा में हर स्टेप पर सर्च स्पेस को आधा करना Linear Search से कई गुना तेज़ क्यों होता है।',
    takeaways: [
      'Why sorted order is the non-negotiable precondition',
      'How cutting the array in half achieves O(log n) lookup speed',
      'Iterative vs recursive trade-offs in real code',
    ],
    takeawaysHi: [
      'Binary Search के लिए ऐरे का sorted (क्रमबद्ध) होना अनिवार्य क्यों है',
      'हर स्टेप पर ऐरे को आधा काटने से O(log n) स्पीड कैसे मिलती है',
      'रियल कोड में Iterative O(1) बनाम Recursive O(log n) स्पेस का अंतर',
    ],
    captions: [
      {
        startSec: 0,
        endSec: 22,
        en: 'Linear search checks items one by one from index 0, taking O(n) time in the worst case.',
        hi: 'Linear Search इंडेक्स 0 से एक-एक एलिमेंट चेक करता है, जिसमें सबसे खराब स्थिति में O(n) समय लगता है।',
      },
      {
        startSec: 22,
        endSec: 46,
        en: 'Binary Search requires a sorted array so we can jump straight to the middle index first.',
        hi: 'Binary Search के लिए ऐरे का सॉर्टेड होना ज़रूरी है ताकि हम सीधे बीच वाले इंडेक्स (mid) को चेक कर सकें।',
      },
      {
        startSec: 46,
        endSec: 72,
        en: 'If Array[mid] equals the target we are done; if smaller, discard the entire left half with low = mid + 1.',
        hi: 'अगर Array[mid] टारगेट के बराबर है तो सर्च पूरी; अगर छोटा है तो बायाँ आधा हिस्सा हटाकर low = mid + 1 कर देते हैं।',
      },
      {
        startSec: 72,
        endSec: 102,
        en: 'If Array[mid] is greater than target, discard the right half by moving high = mid - 1.',
        hi: 'अगर Array[mid] टारगेट से बड़ा है, तो दायाँ आधा हिस्सा हटाकर high = mid - 1 कर देते हैं।',
      },
      {
        startSec: 102,
        endSec: 135,
        en: 'Halving the interval each iteration gives O(log n) time — finding a value among 1,000,000 items in at most 20 steps.',
        hi: 'हर इटरेशन में रेंज आधी होने से समय O(log n) हो जाता है — 10 लाख एलिमेंट्स में भी ज़्यादा से ज़्यादा 20 स्टेप्स!',
      },
    ],
    checkQuestion: 'What is the non-negotiable precondition for Binary Search to eliminate half the array each step?',
    checkOptions: [
      'The array must be sorted in ascending/monotonic order',
      'The array must contain only positive numbers',
      'The array length must be a power of 2',
    ],
    checkCorrectIndex: 0,
  },
  {
    id: 'video:fDKIpRe8GW4',
    youtubeId: 'fDKIpRe8GW4',
    youtubeIdHi: '9HlbVEVt_Y0',
    title: 'Binary Search Visualized in 4 Minutes',
    titleHi: '4 मिनट में Binary Search का विज़ुअल ट्रेस',
    creator: 'Michael Sambol',
    creatorHi: 'Gate Smashers (Hindi)',
    duration: '4:02',
    durationSec: 242,
    titleForHindiVideo: 'Binary Search Algorithm with Example & Recurrence (Hindi)',
    summaryForHindiVideo:
      'Gate Smashers explains Binary Search in Hindi using whiteboard examples—tracing low, mid, and high boundaries along with the recurrence relation T(n) = T(n/2) + c.',
    durationHi: '12:40',
    durationSecHi: 760,
    takeawaysForHindiVideo: [
      'Step-by-step whiteboard trace of low, mid, and high pointers',
      'Deriving O(log n) time complexity from T(n) = T(n/2) + 1',
      'Exam-focused handling of element-found and element-absent termination',
    ],
    level: 'Step-by-Step Trace',
    summary:
      'Clean whiteboard-style animation walking through low, mid, and high pointer updates on both found and not-found test cases.',
    summaryHi:
      'साफ़ व्हाइटबोर्ड एनीमेशन जिसमें target मिलने और न मिलने दोनों केस में low, mid और high पॉइंटर का अपडेट दिखाया गया है।',
    takeaways: [
      'Computing mid = floor((low + high) / 2) cleanly',
      'Shifting low = mid + 1 and high = mid - 1 without off-by-one bugs',
      'Terminating cleanly when low > high',
    ],
    takeawaysHi: [
      'mid = floor((low + high) / 2) को सटीक तरीके से निकालना',
      'बिना off-by-one बग के low = mid + 1 और high = mid - 1 अपडेट करना',
      'टारगेट न मिलने पर low > high होते ही लूप को सही तरीके से बंद करना',
    ],
    captions: [
      {
        startSec: 0,
        endSec: 45,
        en: 'Start with two boundary pointers: low at index 0 and high at the last index n - 1.',
        hi: 'दो बाउंड्री पॉइंटर से शुरू करें: low को इंडेक्स 0 पर और high को आखिरी इंडेक्स n - 1 पर रखें।',
      },
      {
        startSec: 45,
        endSec: 95,
        en: 'Calculate the middle index using floor((low + high) / 2) and inspect Array[mid].',
        hi: 'floor((low + high) / 2) से बीच का इंडेक्स mid निकालें और Array[mid] की वैल्यू देखें।',
      },
      {
        startSec: 95,
        endSec: 150,
        en: 'Always move past mid using low = mid + 1 or high = mid - 1 so the search window strictly shrinks.',
        hi: 'हमेशा mid को छोड़कर low = mid + 1 या high = mid - 1 सेट करें ताकि सर्च विंडो हर बार छोटी हो।',
      },
      {
        startSec: 150,
        endSec: 200,
        en: 'Keep looping while low <= high — checking low == high is crucial when one element remains.',
        hi: 'जब तक low <= high है लूप चलाएँ — आखिरी एक एलिमेंट चेक करने के लिए low == high बहुत ज़रूरी है।',
      },
      {
        startSec: 200,
        endSec: 242,
        en: 'If low crosses above high, the target is guaranteed absent and we return -1.',
        hi: 'अगर low, high से बड़ा हो जाए तो टारगेट ऐरे में मौजूद नहीं है और हम -1 रिटर्न करते हैं।',
      },
    ],
    checkQuestion: 'After checking Array[mid] and finding Array[mid] < target, how should low update?',
    checkOptions: [
      'Set low = mid',
      'Set low = mid + 1 to strictly exclude mid and the left half',
      'Set high = mid - 1',
    ],
    checkCorrectIndex: 1,
  },
  {
    id: 'video:T98PIp4omUA',
    youtubeId: 'T98PIp4omUA',
    youtubeIdHi: 'YJeoQBevNVo',
    title: 'Binary Search — CS50 Concept Short',
    titleHi: 'Binary Search — Harvard CS50 कॉन्सेप्ट शॉर्ट',
    creator: 'Harvard CS50',
    creatorHi: 'CodeHelp - by Babbar (Hindi)',
    duration: '6:10',
    durationSec: 370,
    titleForHindiVideo: 'Binary Search Explained in 1 Video — Theory & Code (Hindi)',
    summaryForHindiVideo:
      'Love Babbar (CodeHelp) breaks down Binary Search in Hindi with real-life intuition, monotonic conditions, integer overflow fixes, and interview-ready implementation.',
    durationHi: '31:20',
    durationSecHi: 1880,
    takeawaysForHindiVideo: [
      'Monotonicity rule: why Binary Search applies beyond simple sorted arrays',
      'Why O(1) random array indexing is mandatory for logarithmic splits',
      'Avoiding overflow bugs and writing clean interview-ready loops',
    ],
    level: 'Deep Foundation',
    summary:
      'First-principles intuition from Harvard CS50 contrasting O(n) sequential search against logarithmic divide-and-conquer.',
    summaryHi:
      'Harvard CS50 की सरल व्याख्या जो O(n) क्रमिक सर्च और लॉगरिदमिक Divide-and-Conquer के बीच का फ़र्क गहराई से समझाती है।',
    takeaways: [
      'Intuitive phonebook & locker-door mental models',
      'Worst-case vs best-case comparison analysis',
      'Why random array access is essential for O(log n)',
    ],
    takeawaysHi: [
      'फ़ोनबुक और लॉकर-डोर उदाहरण से आसान मानसिक मॉडल',
      'Best-case O(1) बनाम Worst-case O(log n) तुलना का विश्लेषण',
      'O(log n) के लिए O(1) रैंडम ऐरे एक्सेस क्यों ज़रूरी है',
    ],
    captions: [
      {
        startSec: 0,
        endSec: 70,
        en: 'Imagine searching a sorted phonebook: opening right in the middle eliminates half the pages immediately.',
        hi: 'मान लीजिए आप सॉर्टेड फ़ोनबुक में नाम ढूँढ रहे हैं: सीधे बीच से खोलने पर आधे पन्ने एक ही बार में हट जाते हैं।',
      },
      {
        startSec: 70,
        endSec: 150,
        en: 'Unlike linear scanning that grows straight with n, halving turns 1,000 pages into just 10 splits.',
        hi: 'Linear Scan में काम n के साथ सीधा बढ़ता है, जबकि आधा करने से 1,000 पन्ने सिर्फ़ 10 स्टेप्स में सिमट जाते हैं।',
      },
      {
        startSec: 150,
        endSec: 235,
        en: 'Best-case Binary Search finishes in O(1) when the very first midpoint matches the target.',
        hi: 'Best-case में अगर पहला mid ही टारगेट निकल जाए तो Binary Search O(1) समय में पूरा हो जाता है।',
      },
      {
        startSec: 235,
        endSec: 310,
        en: 'Binary Search needs O(1) index jumps — that is why arrays work in O(log n) while linked lists do not.',
        hi: 'Binary Search को सीधे इंडेक्स पर जाने (O(1) random access) की ज़रूरत होती है, इसलिए यह Linked List पर O(log n) नहीं देता।',
      },
      {
        startSec: 310,
        endSec: 370,
        en: 'Remember the trade-off: sorting costs O(n log n), so Linear Search wins for a single search on unsorted data.',
        hi: 'ट्रेड-ऑफ़ याद रखें: सॉर्टिंग में O(n log n) लगता है, इसलिए अनसॉर्टेड डेटा में एक बार सर्च करने के लिए Linear Search बेहतर है।',
      },
    ],
    checkQuestion: 'Why does Binary Search achieve O(log n) on arrays but NOT on standard singly linked lists?',
    checkOptions: [
      'Linked lists cannot store integers',
      'Binary Search needs O(1) random index access to jump directly to mid',
      'Arrays always have fewer elements',
    ],
    checkCorrectIndex: 1,
  },
  {
    id: 'video:KXJSjte_OAI',
    youtubeId: 'KXJSjte_OAI',
    youtubeIdHi: 'ZHCP9vFOJiU',
    title: 'Linear vs Binary Search & Big-O Scaling',
    titleHi: 'Linear बनाम Binary Search और Big-O स्केलिंग',
    creator: 'Tom Scott',
    creatorHi: 'CodeWithHarry (Hindi)',
    duration: '5:40',
    durationSec: 340,
    titleForHindiVideo: 'Linear vs Binary Search — Complete C/DSA Comparison (Hindi)',
    summaryForHindiVideo:
      'CodeWithHarry compares Linear Search O(n) and Binary Search O(log n) side by side in Hindi—showing sorted vs unsorted trade-offs and live code execution.',
    durationHi: '16:15',
    durationSecHi: 975,
    takeawaysForHindiVideo: [
      'When unsorted arrays make Linear Search O(n) the practical winner',
      'How Binary Search halves search space repeatedly for massive datasets',
      'Writing clean, bug-free Linear and Binary Search functions side by side',
    ],
    level: 'Strategy & Big-O',
    summary:
      'Side-by-side comparison of Linear Search O(n) vs Binary Search O(log n), showing when sorting pays off and how overflow-safe midpoints work.',
    summaryHi:
      'Linear Search O(n) और Binary Search O(log n) की सीधी तुलना — कब सॉर्टिंग फ़ायदेमंद है और overflow-safe midpoint कैसे काम करता है।',
    takeaways: [
      'Exact crossover point where Binary Search dominates Linear Search',
      'Why unsorted one-off lookups favor Linear Search O(n)',
      'Overflow-safe midpoint formula: low + floor((high - low) / 2)',
    ],
    takeawaysHi: [
      'कब और कितने बड़े डेटा पर Binary Search, Linear Search से बहुत आगे निकल जाता है',
      'अनसॉर्टेड डेटा में एक बार खोजने के लिए Linear Search O(n) क्यों जीतता है',
      'इंटीजर ओवरफ़्लो से बचने का सुरक्षित फ़ॉर्मूला: low + floor((high - low) / 2)',
    ],
    captions: [
      {
        startSec: 0,
        endSec: 65,
        en: 'Linear Search works on ANY array — sorted or unsorted — with zero preprocessing cost.',
        hi: 'Linear Search किसी भी ऐरे (सॉर्टेड या अनसॉर्टेड) पर बिना किसी प्री-प्रोसेसिंग के काम करता है।',
      },
      {
        startSec: 65,
        endSec: 135,
        en: 'For small arrays or a single lookup on unsorted data, Linear Search O(n) beats sorting O(n log n) + Binary Search.',
        hi: 'छोटे ऐरे या अनसॉर्टेड डेटा में एक ही सर्च के लिए Linear Search O(n), सॉर्टिंग O(n log n) + Binary Search से तेज़ है।',
      },
      {
        startSec: 135,
        endSec: 210,
        en: 'Once data is sorted and queried repeatedly, Binary Search scales logarithmically: 1 billion items take only 30 checks.',
        hi: 'डेटा सॉर्ट होने और बार-बार सर्च करने पर Binary Search कमाल करता है: 100 करोड़ एलिमेंट्स में सिर्फ़ 30 चेक!',
      },
      {
        startSec: 210,
        endSec: 275,
        en: 'In C++ or Java, avoid (low + high) / 2 overflow by writing low + (high - low) / 2.',
        hi: 'C++ या Java में (low + high) / 2 से ओवरफ़्लो हो सकता है, इसलिए हमेशा low + (high - low) / 2 लिखें।',
      },
      {
        startSec: 275,
        endSec: 340,
        en: 'Combine Binary Search with monotonic predicates to solve real interview optimization problems in O(log n).',
        hi: 'Monotonic predicates के साथ Binary Search लगाकर आप कठिन इंटरव्यू प्रॉब्लम्स भी O(log n) में हल कर सकते हैं।',
      },
    ],
    checkQuestion: 'When is Linear Search O(n) strictly faster than sorting + Binary Search?',
    checkOptions: [
      'When doing a single one-off search on an unsorted array',
      'When querying a static sorted database 100,000 times',
      'When the array has 1,000,000 already-sorted numbers',
    ],
    checkCorrectIndex: 0,
  },
];

