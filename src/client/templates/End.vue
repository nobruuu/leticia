<template>
  <BvnContainer>
    <BvnRow class="text-center" align-v="center">
      <BvnCol>
        <b-carousel
          id="carousel-header"
          background="#ababab"
          img-width="1024"
          img-height="480"
          class="text-carousel"
        >
          <b-carousel-slide :img-src="headerImage">
            <h1>{{ $t("end.message") }}</h1>
          </b-carousel-slide>
        </b-carousel>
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
import HeaderImage from '../assets/image05.jpg';

export default {
  name: 'end',
  components: { BvnContainer, BvnRow, BvnCol },

  data() {
    return {
      headerImage: HeaderImage
    }
  },

  mounted() {
    //this.$store.commit({ type: 'eraseAll' })
  }
}
</script>

<style scoped>
.text-carousel {
  text-shadow: 3px 3px 3px #000;
}
</style>