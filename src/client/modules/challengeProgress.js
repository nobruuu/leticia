import Axios from 'axios';
import { isEqual } from 'lodash';

import * as Constants from '../services/Constants';
import { deepCopy } from '../services/Utils';
import EventBus from './eventBus';
import { registerChallengeCoordinator } from './challengeCoordinator';

const defaultStages = [
  { path: '/short-challenge/ready' },
  { path: '/short-challenge/description' },
  { path: '/short-challenge/taskform', query: { form: Constants.pretaskForm } },
  { path: '/short-challenge/query', query: { form: Constants.queryForm } },
  { path: '/short-challenge/taskform', query: { form: Constants.posttaskForm } }
];

export function buildStages({ sessionFlow, tasks }) {
  const challenge = sessionFlow.stages.find(stage => stage.path === '/challenge');
  return tasks.flatMap(task => (challenge?.stages ?? defaultStages).map(template => {
    const stage = deepCopy(template);
    stage.query = { task: task.searchTaskId, ...stage.query };
    return stage;
  }));
}

export function validAssignment(getters) {
  const { stageIndex, tasks, stages, sessionFlow, flowIndex } = getters;
  return Number.isInteger(stageIndex) && stageIndex >= 0 && Array.isArray(tasks) && tasks.length > 0 &&
    Array.isArray(stages) && stageIndex <= stages.length &&
    Array.isArray(sessionFlow?.stages) && sessionFlow.stages[flowIndex]?.path === '/challenge' && isEqual(stages, buildStages(getters));
}

export function saveChallenge(store) {
  const username = store.state.auth.user.username;
  const { userData: state, sessionFlow } = store.getters;
  return Axios.post(`${Constants.backendApiUrl}/userdata/${username}`, { username, state, sessionFlow });
}

export function loadChallenge(store, router) {
  const { stages, stageIndex } = store.getters;
  if (stageIndex < stages.length) return router.replace(stages[stageIndex]);
  EventBus.$emit('leticia-timer-stop');
  EventBus.$emit('leticia-next-stage');
}

// Both normal entry and a direct reload need the same single-flight save and advance.
export function registerProgress(store, router) {
  registerChallengeCoordinator(async () => {
    const previous = store.getters.stageIndex;
    try {
      store.commit({ type: 'nextStageIndex' });
      await saveChallenge(store).catch(err => {
        store.commit({ type: 'setStageIndex', amount: previous });
        throw err;
      });
      await loadChallenge(store, router);
    } catch (err) {
      console.error('Error while advancing the challenge', err);
      alert('An error occurred while advancing the challenge [Code 462-SAVE]');
    }
  });
}

// A reload mounts the substage directly, bypassing Challenge.vue. Reattach only
// to the matching local assignment, without saving, shuffling or redirecting.
export function restoreChallenge(store, router, route) {
  const { stageIndex, stages, sessionFlow, flowIndex, lastVisitedDoc } = store.getters;
  const stage = stages?.[stageIndex];
  if (!stage || !validAssignment(store.getters)) return;
  const viewingDocument = stage.path === '/search' && route.path === '/page' &&
    lastVisitedDoc?.path_s && lastVisitedDoc.docId_s === route.query.id;
  const sameStage = stage.path === route.path &&
    Object.entries(stage.query).every(([key, value]) => route.query[key] === String(value));
  if (!sameStage && !viewingDocument) return;

  registerProgress(store, router);
  const { timerTime, timerStatus, timerDuration } = store.state;
  const limit = sessionFlow.stages[flowIndex].timeLimit;
  if (limit > 0 && (timerStatus === 'running' || timerStatus === 'paused') &&
      Number.isInteger(timerTime) && timerTime >= 0 && timerTime <= limit * 60) {
    EventBus.$emit('leticia-timer-create', { totalTime: timerTime, duration: timerDuration });
  }
}
