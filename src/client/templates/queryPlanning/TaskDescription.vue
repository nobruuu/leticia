<template>
  <BvnContainer>
    <BvnRow>
      <BvnCol>
        <BvnCard :header="currentTask.title" class="text-center">
          <BvnCardText>{{ currentTask.description }}</BvnCardText>
        </BvnCard>
      </BvnCol>
    </BvnRow>
    <br>
    <BvnRow class="text-right">
      <BvnCol>
        <BvnButton @click="nextStage" variant="success">{{ $t("queryPlanning.taskDescription.nextStageButton") }}</BvnButton>
      </BvnCol>
    </BvnRow>
  </BvnContainer>
</template>

<script>
import { BButton as BvnButton } from 'bootstrap-vue-next/components/BButton';
import { BCard as BvnCard, BCardText as BvnCardText } from 'bootstrap-vue-next/components/BCard';
import {
  BContainer as BvnContainer,
  BRow as BvnRow,
  BCol as BvnCol
} from 'bootstrap-vue-next/components/BContainer';
import EventBus from '../../modules/eventBus';

export default {
  components: { BvnContainer, BvnRow, BvnCol, BvnCard, BvnCardText, BvnButton },
  data() {
    return {
      currentStage: this.$store.getters.stages[this.$store.getters.stageIndex],
      currentTask: {}
    }
  },

  computed: {
    loggedIn() {
      return this.$store.state.auth.status.loggedIn;
    }
  },

  mounted() {
    this.currentTask = this.$store.getters.tasks.find((e) => { return e.searchTaskId === this.currentStage.query.task });
    this.$store.commit({ type: 'setCurrentTask', task: this.currentTask });
    console.log('CurrentTask', this.currentTask, this.currentStage.query.task);
    //let nextStage = this.$store.getters.stages[this.$store.getters.stageIndex];
    //this.$router.replace(nextStage);
  },

  methods: {
    nextStage() {
      EventBus.$emit('leticia-next-challenge');
    }
  }
}
</script>

<style scoped>

</style>