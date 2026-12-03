<template>
  <BvnContainer>
    <BvnRow>
      <h1>{{ $t("typingTest.titleInstructions") }}</h1>
    </BvnRow>
    <br>
    <BvnRow>
      <b-card :img-src="image" img-right>
        <b-card-text>
          <p>{{ $t("typingTest.instructions[0]") }}</p>
          <p>{{ $t("typingTest.instructions[1]") }}</p>
          <p>{{ $t("typingTest.instructions[2]") }}</p>
          <p>{{ $t("typingTest.instructions[3]") }}</p>
        </b-card-text>
      </b-card>
    </BvnRow>
    <br>
    <BvnRow>
      <BvnCol class="text-right">
        <b-button @click="nextStage" variant="success">{{ $t("typingTest.nextStageButton") }}</b-button>
      </BvnCol>
    </BvnRow>
  </BvnContainer>
</template>

<script>
import {
  BContainer as BvnContainer,
  BRow as BvnRow,
  BCol as BvnCol
} from 'bootstrap-vue-next/components/BContainer';
import ActionSender from '../../services/ActionSender';
import EventBus from '../../modules/eventBus';

import Image from '../../assets/image02.jpg';

export default {
  name: 'typing-instructions',
  components: { BvnContainer, BvnRow, BvnCol },

  data() {
    return {
      instructions: '',
      image: Image
    }
  },

  computed: {
    loggedIn() {
      return this.$store.state.auth.status.loggedIn;
    }
  },

  mounted() {
    this.instructions = this.$store.getters.sessionFlow.instructions || 'No hay instrucciones';
  },

  methods: {
    nextStage() {
      EventBus.$emit('leticia-next-stage');
    }
  }
}
</script>

<style scoped>

</style>