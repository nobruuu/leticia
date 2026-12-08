<template>
  <BvnContainer>
    <div id="stroop-instructions" v-if="state==='instructions'">
      <BvnCard>
        <p>
          {{ $t("stroopTest.instructions[0]") }}
        </p>
        <p>
          {{ $t("stroopTest.instructions[1]") }}
        </p>
        <p>
          {{ $t("stroopTest.instructions[2]") }}
        </p>
        <h1 class="text-center text-red">
          {{ $t("stroopTest.instructions[3]") }}
        </h1>
        <p>
          {{ $t("stroopTest.instructions[4]") }}
        </p>
        <p>
          {{ $t("stroopTest.instructions[5]") }}
        </p>
        <h1 class="text-center text-blue">
          {{ $t("stroopTest.instructions[6]") }}
        </h1>
        <p>
          {{ $t("stroopTest.instructions[7]") }}
        </p>
        <p>
          {{ $t("stroopTest.instructions[8]") }}
        </p>
      </BvnCard>
      <br>
      <BvnRow class="text-right">
        <BvnCol>
          <BvnButton @click="skipInstructions" variant="success">{{ $t("stroopTest.skipInstructionsButton") }}</BvnButton>
        </BvnCol>
      </BvnRow>
    </div>
    <div id="stroop-countdown" v-else-if="state==='countdown'">
      <BvnRow class="text-center">
        <BvnCol>
          <h1>{{ countdownLabel }}</h1>
        </BvnCol>
      </BvnRow>
    </div>
    <div id="stroop-test" v-else-if="state==='test'">
      <BvnCard>
        <BvnForm>
          <div>
            {{ $t("stroopTest.matchQuestion") }}
          </div>
          <div :class="`text-center background ${currentColor}`">
            <h1 v-if="stroopLock"><br></h1>
            <h1 v-else>{{ currentText }}</h1>
          </div>
          <BvnRow>
            <BvnCol cols="6" offset="3" class="text-center">
              <BvnProgress :max="100" height="3px" class="rounded-0" style="background-color: #eee">
                <BvnProgressBar :value="completedPerc" style="background-color: #2196f3; transition: all 0.1s linear" />
              </BvnProgress>
            </BvnCol>
          </BvnRow>
          <br>
          <BvnRow>
            <BvnCol cols="6" offset="3" class="text-center">
              <BvnButton variant="primary" :disabled="stroopLock" @click="selectAnswer($event, 'Match')">{{ $t("stroopTest.yes") }}</BvnButton>
              <BvnButton variant="primary" :disabled="stroopLock" @click="selectAnswer($event, 'Mismatch')">{{ $t("stroopTest.no") }}</BvnButton>
            </BvnCol>
          </BvnRow>
        </BvnForm>
      </BvnCard>
    </div>
    <div id="stroop-loading" v-else>
      <BvnRow class="text-center">
        <BvnCol>
          <font-awesome-icon :icon="['fas', 'spinner']" size="3x" spin></font-awesome-icon>
        </BvnCol>
      </BvnRow>
    </div>
  </BvnContainer>
</template>

<script>
import { BForm as BvnForm } from 'bootstrap-vue-next/components/BForm';
import { BButton as BvnButton } from 'bootstrap-vue-next/components/BButton';
import { BCard as BvnCard } from 'bootstrap-vue-next/components/BCard';
import { BProgress as BvnProgress, BProgressBar as BvnProgressBar } from 'bootstrap-vue-next/components/BProgress';
import {
  BContainer as BvnContainer,
  BRow as BvnRow,
  BCol as BvnCol
} from 'bootstrap-vue-next/components/BContainer';
import Axios from 'axios';

import * as Constants from '../../services/Constants';
import { getVueArray, deepCopy } from '../../services/Utils';
import EventBus from '../../modules/eventBus';

const RESPONSE_TIME_MS = 3000;
const REFRESH_TIME_MS = 100;
const RESPONSE_LOCK_MS = 250;
const TRIALS_AMOUNT = 20;

export default {
  components: {
    BvnForm,
    BvnButton,
    BvnCard,
    BvnContainer,
    BvnRow,
    BvnCol,
    BvnProgress,
    BvnProgressBar
  },

  data() {
    return {
      state: 'loading',
      formId: '',
      answers: [],
      trialCounter: 0,
      stroopTimer: null,
      stroopTimerCounter: 0,
      stroopLock: false,
      countdownTimer: null,
      countdownTimerCounter: 0,
      countdownLabel: 0,
      initTime: 0,
      currentText: '',
      currentColor: '',
      lastTextIdx: null,
      lastColorIdx: null,
      textColors: this.$i18n.t('stroopTest.textColors'),
      styleColors: [ 'text-yellow', 'text-blue', 'text-pink', 'text-orange', 'text-red', 'text-green' ],
      colorRef: [ 'Yellow', 'Blue', 'Pink', 'Orange', 'Red', 'Green' ],
      pretaskFormId: `stroop-${Constants.pretaskForm}`,
      posttaskFormId: `stroop-${Constants.posttaskForm}`
    }
  },

  computed: {
    completedPerc() {
      return Math.round((this.stroopTimerCounter / RESPONSE_TIME_MS) * 100);
    },
    loggedIn() {
      return this.$store.state.auth.status.loggedIn;
    },
    currentUser() {
      return this.$store.state.auth.user;
    }
  },
  
  mounted() {
    this.state = 'instructions';
    this.formId = this.$route.query.form;
  },

  methods: {
    skipInstructions() {
      this.state = 'countdown';
      this.setCountdown();
    },
    setCountdown() {
      let timerGoal = 3;
      this.countdownLabel = 3;

      this.countdownTimer = setInterval(() => {
        //console.log('Countdown!', this.countdownLabel, this.countdownTimerCounter);
        this.countdownTimerCounter += 1;
        this.countdownLabel -= 1;

        if (this.countdownTimerCounter >= timerGoal) {
          clearInterval(this.countdownTimer);
          this.state = 'test';
          this.displayNextElement();
        }
      }, 1000);
    },
    selectAnswer(evt, response) {
      clearInterval(this.stroopTimer);

      let isCorrectAnswer = (response === 'Match' && this.lastTextIdx === this.lastColorIdx) || (response === 'Mismatch' && this.lastTextIdx !== this.lastColorIdx);
      let answerTime = Date.now() - this.initTime;

      let stroopRes = {
        trialNumber: this.trialCounter,
        currentText: this.colorRef[this.lastTextIdx],
        currentColor: this.colorRef[this.lastColorIdx],
        userAnswer: response,
        answerTime: answerTime,
        isCorrectAnswer: isCorrectAnswer,
        clientTimestamp: this.initTime
      };

      console.log('StroopResponse', response, answerTime, isCorrectAnswer, stroopRes);

      this.answers.push(stroopRes);
      this.displayNextElement();
    },
    createTimer() {
      this.stroopTimerCounter = 0;
      this.stroopTimer = setInterval(this.timerCallback, REFRESH_TIME_MS);
    },
    timerCallback() {
      this.stroopTimerCounter += REFRESH_TIME_MS;
      //console.log('StroopTimer!', this.stroopTimerCounter);

      if (this.stroopTimerCounter >= RESPONSE_TIME_MS) {
        this.selectAnswer(null, 'Timeout');
        //console.log('StroopTimerEnd!');
      }
    },
    displayNextElement() {
      this.stroopLock = true;

      let stroopLockTimer = setTimeout(() => {
        this.stroopLock = false;
        this.trialCounter++;

        if (this.trialCounter <= TRIALS_AMOUNT) {
          // Generate random colors
          let textIdx = this.randomInt(0, this.textColors.length - 1);
          let colorIdx = this.randomInt(0, this.styleColors.length - 1);
          let equal = this.randomBool();

          // Verify that last color doesn't repeat
          while ((textIdx === this.lastTextIdx) || (colorIdx === this.lastColorIdx)) {
            textIdx = this.randomInt(0, this.textColors.length - 1);

            if (equal) colorIdx = textIdx;
            else colorIdx = this.randomInt(0, this.styleColors.length - 1);
          }

          // Assign text and color
          this.currentText = this.textColors[textIdx];
          this.currentColor = this.styleColors[colorIdx];

          // Backup last used text and color
          this.lastTextIdx = textIdx;
          this.lastColorIdx = colorIdx;

          // Set timers
          this.initTime = Date.now();
          this.createTimer();
        }
        else {
          this.state = 'loading';
          this.submitAnswers();
        }
      }, RESPONSE_LOCK_MS);
    },
    submitAnswers() {
      if (this.loggedIn) {
        let response = {
          username: this.currentUser.username,
          taskId: deepCopy(this.$route.query.task || 'no-task'),
          formId: deepCopy(this.$route.query.form || 'stroop'),
          clientTimestamp: Date.now(),
          answers: deepCopy(getVueArray(this.answers))
        }

        console.log('StroopResponses', response);

        Axios.post(`${Constants.backendApiUrl}/answers`, response)
          .then((res) => {
            EventBus.$emit('leticia-next-challenge');
          })
          .catch((err) => {
            console.error(err);
            alert('An error ocurred while submitting the answers [Code 477]');
          });
      }
    },
    randomInt(min, max) {
      // Random integer between min and max (inclusive)
      return Math.floor(Math.random() * (max - min + 1) + min);
    },
    randomBool() {
      // Random boolean (with equal probability)
      return !!(Math.random < 0.5);
    }
  }
}
</script>

<style scoped>
.background {
  background-color: #eeeeee;
}

.text-yellow {
  font-weight: bold;
  color: gold;
}

.text-red {
  font-weight: bold;
  color: red;
}

.text-blue {
  font-weight: bold;
  color: blue;
}

.text-orange {
  font-weight: bold;
  color: darkorange;
}

.text-pink {
  font-weight: bold;
  color: hotpink;
}

.text-green {
  font-weight: bold;
  color: green;
}
</style>
