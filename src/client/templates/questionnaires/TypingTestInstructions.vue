<template>
  <BvnContainer>
    <BvnRow>
      <h1>{{ $t("typingTest.titleInstructions") }}</h1>
    </BvnRow>
    <br>
    <BvnRow>
      <BvnCard :img-src="image" img-placement="end" :img-attrs="{ class: 'card-img-right' }">
        <BvnCardText>
          <p>{{ $t("typingTest.instructions[0]") }}</p>
          <p>{{ $t("typingTest.instructions[1]") }}</p>
          <p>{{ $t("typingTest.instructions[2]") }}</p>
          <p>{{ $t("typingTest.instructions[3]") }}</p>
        </BvnCardText>
      </BvnCard>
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
import { BCard as BvnCard, BCardText as BvnCardText } from 'bootstrap-vue-next/components/BCard';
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
  components: { BvnContainer, BvnRow, BvnCol, BvnCard, BvnCardText },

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