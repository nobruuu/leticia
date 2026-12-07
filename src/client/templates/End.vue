<template>
  <BvnContainer>
    <BvnRow class="text-center" align-v="center">
      <BvnCol>
        <BvnCarousel
          id="carousel-header"
          background="#ababab"
          img-width="1024"
          img-height="480"
          class="text-carousel"
          style="background-color: #ababab"
          role="region"
          aria-busy="false"
        >
          <BvnCarouselSlide :img-src="headerImage">
            <h1>{{ $t("end.message") }}</h1>
          </BvnCarouselSlide>
        </BvnCarousel>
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
import {
  BCarousel as BvnCarousel,
  BCarouselSlide as BvnCarouselSlide
} from 'bootstrap-vue-next/components/BCarousel';
import { useProvideDefaults } from 'bootstrap-vue-next/composables/useProvideDefaults';
import HeaderImage from '../assets/image05.jpg';

export default {
  name: 'end',
  components: { BvnContainer, BvnRow, BvnCol, BvnCarousel, BvnCarouselSlide },

  setup() {
    useProvideDefaults({ BImg: { fluid: true } }, true);
  },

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
