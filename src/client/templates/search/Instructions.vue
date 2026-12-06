<template>
  <BvnContainer>
    <BvnRow>
      <h1>{{ $t("search.instructions.title") }}</h1>
    </BvnRow>
    <br>
    <BvnRow>
      <BvnCard :img-src="image" img-placement="end" :img-attrs="{ class: 'card-img-right' }">
        <BvnCardText>
          <p>{{ $t("search.instructions.text[0]") }}</p>
          <p>{{ $t("search.instructions.text[1]", { numDocs: minDocs }) }}</p>
          <p>{{ $t("search.instructions.text[2]") }}</p>
          <div class="text-center">
            <BvnButton variant="primary">
              <font-awesome-icon :icon="['fas', 'bookmark']"></font-awesome-icon>
              {{ $t("navbar.bookmark") }}
            </BvnButton>
            <BvnButton variant="primary">
              <font-awesome-icon :icon="['fas', 'file']"></font-awesome-icon>
              {{ $t("navbar.unbookmark") }}
            </BvnButton>
          </div>
          <br>
          <p>{{ $t("search.instructions.text[3]") }}</p>
          <div class="text-center">
            <BvnButton variant="info">
              <font-awesome-icon :icon="['fas', 'arrow-left']"></font-awesome-icon>
              {{ $t("navbar.backButton") }}
            </BvnButton>
          </div>
          <br>
          <p>{{ $t("search.instructions.text[4]", { numDocs: minDocs }) }}</p>
          <div class="text-center">
            <BvnButton variant="success">
              <font-awesome-icon :icon="['fas', 'check']"></font-awesome-icon>
              {{ $t("navbar.finishSearch") }}
            </BvnButton>
          </div>        
        </BvnCardText>
      </BvnCard>
    </BvnRow>
    <br>
    <BvnRow>
      <BvnCol class="text-right">
        <BvnButton @click="nextStage" variant="success">{{ $t("search.instructions.continueButton") }}</BvnButton>
      </BvnCol>
    </BvnRow>
    <br>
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
import ActionSender from '../../services/ActionSender';
import EventBus from '../../modules/eventBus';

import Image from '../../assets/image04.jpg';

export default {
  name: 'instructions',
  components: { BvnContainer, BvnRow, BvnCol, BvnCard, BvnCardText, BvnButton },

  data() {
    return {
      instructions: '',
      image: Image,
      minDocs: 0
    }
  },

  computed: {
    loggedIn() {
      return this.$store.state.auth.status.loggedIn;
    }
  },

  mounted() {
    this.instructions = this.$store.getters.sessionFlow.instructions || "There's no instructions";
    this.minDocs = this.$store.getters.sessionFlow.minDocs || 3;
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