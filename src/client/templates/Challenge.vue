<template>
  <BvnContainer id="challenge">
    <BvnRow>
      <router-view id="current-stage"></router-view>
    </BvnRow>
    <!--
    <hr>
    <b-row>
      <div>
        TaskIndex: {{ taskIndex }}<br>
        StageIndex: {{ stageIndex }}<br>
        NewIndex: {{ newIndex }}
      </div>
      <div>
        <pre>{{ currentTasks }}</pre>
        <pre>{{ currentStages }}</pre>
      </div>
    </b-row>
    -->
  </BvnContainer>
</template>

<script>
import {
  BContainer as BvnContainer,
  BRow as BvnRow
} from 'bootstrap-vue-next/components/BContainer';
// TODO implement generic challenge
import Axios from 'axios';
import { runChallengeTransition } from '../modules/challengeCoordinator';
import { buildStages, validAssignment, registerProgress, saveChallenge, loadChallenge } from '../modules/challengeProgress';
import * as Constants from '../services/Constants';

export default {
  components: { BvnContainer, BvnRow },
  data() {
    return {
      taskAmount: 3
    }
  },

  computed: {
    currentUser() {
      return this.$store.state.auth.user;
    },
    loggedIn() {
      return this.$store.state.auth.status.loggedIn;
    }
  },

  // dgacitua definitions
  // next-stage: Advance to the following global action (Consent, Demographic, TypingTest, ShortChallenge, etc.)
  // next-challenge: Advance to the following step inside a challenge (Short or Extended)
  created() {
    registerProgress(this.$store, this.$router);
  },

  mounted() {
    return runChallengeTransition(() => this.initializeChallenge());
  },

  // The coordinator intentionally survives navigation to sibling substages.
  methods: {
    async initializeChallenge() {
      try {
        await this.importSessionFlow();
        // Begin the challenge from start
        if (this.$store.getters.stageIndex == null) {
          // A partial assignment is not permission to shuffle the user's tasks again.
          if (this.$store.getters.tasks?.length || this.$store.getters.stages?.length) {
            throw new Error('Incomplete challenge snapshot');
          }
          await this.importTasks();
          this.$store.commit({ type: 'setStages', stages: buildStages(this.$store.getters) });
          this.$store.commit({ type: 'setStageIndex', amount: 0 });
        }
        // If user has already begun the challenge
        else if (!validAssignment(this.$store.getters)) {
          throw new Error('Challenge snapshot does not match the session flow; resume stopped');
        }
        await saveChallenge(this.$store);
        await loadChallenge(this.$store, this.$router);
      }
      catch (err) {
        console.error(err);
        alert('An error ocurred while loading the challenge [Code 462-G0]');
      }
    },
    importTasks() {
      return Axios.get(`${Constants.backendApiUrl}/tasks/shuffle?username=${this.currentUser.username}&num=${this.taskAmount}`)
        .then((res) => {
          this.$store.commit({ type: 'setTasks', tasks: res.data });
          console.log('Search Tasks loaded!');
          return Promise.resolve();
        })
        .catch((err) => {
          console.error(err);
          alert('An error ocurred while loading tasks [Code 462-G1]');
          return Promise.reject();
        });
    },
    importSessionFlow() {
      const flow = this.$store.getters.sessionFlow;
      if (flow && Array.isArray(flow.stages) && flow.stages.length) {
        return Promise.resolve();
      }
      if (this.$store.getters.stageIndex != null || this.$store.getters.tasks?.length) {
        return Promise.reject(new Error('Assigned challenge has no valid session flow'));
      }
      return Axios.get(`${Constants.backendApiUrl}/flows/${Constants.currentSessionFlow}`)
        .then((res) => {
          if (!Array.isArray(res.data?.stages) || !res.data.stages.length) {
            throw new Error('Invalid session flow');
          }
          this.$store.commit({ type: 'setSessionFlow', sessionFlow: res.data });
          return Promise.resolve();
        })
        .catch((err) => {
          console.error(err);
          alert('An error ocurred while loading session flow [Code 462-G2]');
          return Promise.reject();
        });
    }
  }
}
</script>

<style scoped>
</style>
