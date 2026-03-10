const assert = require("assert");
const { createInitialState, setDirection, step, makeRng, randomEmptyCell } = require("../gameLogic");

function testMovement() {
  let state = createInitialState({ cols: 6, rows: 6, seed: 1 });
  state = step(state);
  assert.deepStrictEqual(state.snake[0], { x: 4, y: 3 });
  state = setDirection(state, { x: 0, y: -1 });
  state = step(state);
  assert.deepStrictEqual(state.snake[0], { x: 4, y: 2 });
}

function testWallCollision() {
  let state = createInitialState({ cols: 4, rows: 4, seed: 1 });
  state = step(state); // head at (3,2)
  state = step(state); // moves to (4,2) => wall
  assert.strictEqual(state.alive, false);
}

function testSelfCollision() {
  let state = createInitialState({ cols: 5, rows: 5, seed: 1 });
  state = setDirection(state, { x: 0, y: -1 });
  state = step(state);
  state = setDirection(state, { x: -1, y: 0 });
  state = step(state);
  state = setDirection(state, { x: 0, y: 1 });
  state = step(state);
  assert.strictEqual(state.alive, false);
}

function testGrowth() {
  let state = createInitialState({ cols: 6, rows: 6, seed: 1 });
  // Place food directly ahead
  state.food = { x: state.snake[0].x + 1, y: state.snake[0].y };
  const lengthBefore = state.snake.length;
  state = step(state);
  assert.strictEqual(state.snake.length, lengthBefore + 1);
  assert.strictEqual(state.score, 1);
}

function testFoodPlacement() {
  const rng = makeRng(123);
  const snake = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 2, y: 0 },
  ];
  const food = randomEmptyCell(4, 4, snake, rng);
  assert.ok(food);
  assert.notDeepStrictEqual(food, { x: 0, y: 0 });
  assert.notDeepStrictEqual(food, { x: 1, y: 0 });
  assert.notDeepStrictEqual(food, { x: 2, y: 0 });
}

function run() {
  testMovement();
  testWallCollision();
  testSelfCollision();
  testGrowth();
  testFoodPlacement();
  console.log("All Snake logic tests passed.");
}

run();
