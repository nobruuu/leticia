<template>
  <BvnContainer id="user-hub">
    <BvnRow>
      <h1>{{ $t("userHub.title") }}</h1>
    </BvnRow>
    <br>
    <BvnRow>
      <BvnCol>
        {{ $t("userHub.completedPerc") }}:
        <BvnProgress :max="100" height="2rem" :value="completedPerc">
          <BvnProgressBar :value="completedPerc">
            <i18n-t keypath="userHub.completedBar" tag="span">
              <strong>{{ completedPerc }}%</strong>
            </i18n-t>
          </BvnProgressBar>
        </BvnProgress>
      </BvnCol>
    </BvnRow>
    <br>
    <BvnRow class="text-center">
      <BvnCol>
        <BvnButton @click="resumeStudy" variant="success">{{ $t("userHub.goButton") }}</BvnButton>
      </BvnCol>
    </BvnRow>
  </BvnContainer>
</template>

<script>
import { BProgress as BvnProgress, BProgressBar as BvnProgressBar } from 'bootstrap-vue-next/components/BProgress';
import { BButton as BvnButton } from 'bootstrap-vue-next/components/BButton';
import {
  BContainer as BvnContainer,
  BRow as BvnRow,
  BCol as BvnCol
} from 'bootstrap-vue-next/components/BContainer';
import Axios from 'axios';

import * as Constants from '../../services/Constants';
import ActionSender from '../../services/ActionSender';
import EventBus from '../../modules/eventBus';
import { stopChallengeCoordinator } from '../../modules/challengeCoordinator';

export default {
  name: 'UserHub',
  components: { BvnContainer, BvnRow, BvnCol, BvnButton, BvnProgress, BvnProgressBar },

  data() {
    return { resuming: false };
  },

  computed: {
    loggedIn() {
      return this.$store.state.auth.status.loggedIn;
    },
    currentUser() {
      return this.$store.state.auth.user;
    },
    completedPerc() {
      let flowIndex = this.$store.getters.flowIndex || 0;
      let sessionLength = this.$store.getters.sessionFlow.stages.length || 1;
      return Math.round((flowIndex / sessionLength) * 100);
    }
  },

  methods: {
    async resumeStudy(evt) {
      if (this.resuming) return;
      this.resuming = true;
      try {
        await stopChallengeCoordinator();
        // Resume stage from challenge
        if (this.$store.getters.flowIndex >= 0) {
          console.log('Resuming Challenge!');
            
          let nextFlowStage = this.$store.getters.sessionFlow.stages[this.$store.getters.flowIndex].path;
          let nextFlowParams = this.$store.getters.sessionFlow.stages[this.$store.getters.flowIndex].params;
          let nextFlowTimeLimit = this.$store.getters.sessionFlow.stages[this.$store.getters.flowIndex].timeLimit;

          const { timerTime, timerDuration } = this.$store.state;
          await this.saveUserData();
          if (nextFlowTimeLimit > 0) {
            EventBus.$emit('leticia-timer-create', { totalTime: timerTime, duration: timerDuration });
          }
          await this.$router.replace({ path: nextFlowStage });
        }
        // Start new challenge
        else {
          console.log('Starting Challenge!');
          this.$store.commit({ type: 'setFlowIndex', amount: 0 });
        
          let nextFlowStage = this.$store.getters.sessionFlow.stages[this.$store.getters.flowIndex].path;
          let nextFlowParams = this.$store.getters.sessionFlow.stages[this.$store.getters.flowIndex].params;
          let nextFlowTimeLimit = this.$store.getters.sessionFlow.stages[this.$store.getters.flowIndex].timeLimit;
        
          const timerTime = nextFlowTimeLimit;
          await this.saveUserData();
          if (nextFlowTimeLimit > 0) {
            EventBus.$emit('leticia-timer-create', { totalTime: timerTime });
          }
          await this.$router.replace({ path: nextFlowStage });
        }
      }
      catch (err) {
        console.error(err);
        alert('An error ocurred while saving session progress [Code 462-SAVE]');
      }
      finally { this.resuming = false; }
    },
    saveUserData() {
      let userdata = {
        username: this.currentUser.username,
        state: this.$store.getters.userData,
        sessionFlow: this.$store.getters.sessionFlow
      };

      return Axios.post(`${Constants.backendApiUrl}/userdata/${this.currentUser.username}`, userdata)
        .then(res => console.log('UserData saved on server!'))
        .catch(err => {
          console.error('Error while saving UserData on server', err);
          throw err;
        });
    }
  }
}
</script>

<style scoped>
</style>