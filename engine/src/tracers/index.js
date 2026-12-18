import { tracer as linearSearch } from './linear-search.js';
import { tracer as binarySearch } from './binary-search.js';
import { tracer as bubbleSort } from './bubble-sort.js';
import { tracer as insertionSort } from './insertion-sort.js';
import { tracer as mergeSort } from './merge-sort.js';
import { tracer as quickSort } from './quick-sort.js';
import { tracer as bfs } from './bfs.js';
import { tracer as dfs } from './dfs.js';
import { tracer as treeTraversal } from './tree-traversal.js';
import { tracer as stackQueue } from './stack-queue.js';
import { tracer as fibonacci } from './fibonacci.js';

export const TRACERS = Object.create(null);
for (const tracer of [
  linearSearch, binarySearch, bubbleSort, insertionSort, mergeSort, quickSort,
  bfs, dfs, treeTraversal, stackQueue, fibonacci
]) TRACERS[tracer.id] = tracer;
