import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import ProjectDetail from '../Project/ProjectDetail';
import './Home.scss';

import logoIcon from '../../assets/logo.svg';
import arrowRightIcon from '../../assets/arrowbotton.svg';
import defaultIcon from '@/assets/icon.svg';
import leftArrowIcon from '../../assets/home/left.svg';
import rightArrowIcon from '../../assets/home/right.svg';
import guideImage1 from '../../assets/home/guide1.png';
import guideImage2 from '../../assets/home/guide2.png';
import guideImage3 from '../../assets/home/guide3.png';

const CHROME_EXTENSION_URL =
  'https://chromewebstore.google.com/detail/mcopeajamebfhoalilihlmjfllgdpbkn';

// 프로젝트가 하나도 없을 때 리콜 배너 자리에 보여주는 사용 가이드
const GUIDE_CARDS = [
  {
    id: 'extension',
    image: guideImage1,
    title: '크롬확장 프로그램으로\n빠르게 링크를 저장하기',
    caption: '크롬확장 프로그램 다운 받으러 가기 →',
    url: CHROME_EXTENSION_URL,
  },
  {
    id: 'project',
    image: guideImage2,
    title: '저장한 링크를 내 목적에 맞게\n다시 모아봐요',
    caption: '프로젝트',
  },
  {
    id: 'recall',
    image: guideImage3,
    title: '홈배너에 나를 위한\n맞춤 추천 북마크도 제공해요!',
    caption: '오늘의 추천 북마크',
  },
];

const Home = () => {
  const sliderRef = useRef(null);
  const autoSlideTimerRef = useRef(null);
  const [isPaused, setIsPaused] = useState(false);

  const navigate = useNavigate();
  const [nickname, setNickname] = useState('사용자');
  const [recentLinks, setRecentLinks] = useState([]);
  const [projects, setProjects] = useState([]);
  // 상태와 관계없이 프로젝트가 하나라도 있는지 (null: 아직 모름 → 가이드/리콜 둘 다 숨김)
  const [hasAnyProject, setHasAnyProject] = useState(null);
  const [recallCards, setRecallCards] = useState([]);
  const [selectedProject, setSelectedProject] = useState(null);

  // 개발 서버에서만 /home?guide 로 가이드를 강제 노출 (프로젝트가 있는 계정으로 확인용)
  const forceGuide =
    import.meta.env.DEV && new URLSearchParams(window.location.search).has('guide');
  const showGuide = forceGuide || hasAnyProject === false;
  const slideCount = showGuide ? GUIDE_CARDS.length : recallCards.length;

  const openLink = (id) => navigate(`/link/${id}`);

  const openProjectDetail = (project) => {
    setSelectedProject(project);
  };

  const handleGuideClick = (card) => {
    if (card.url) window.open(card.url, '_blank', 'noopener,noreferrer');
  };

  const fetchHomeData = async () => {
    const token = localStorage.getItem('accessToken');
    if (!token) return;

    const headers = { Authorization: `Bearer ${token}` };

    try {
      const userRes = await axios.get('/api/users/me', { headers });
      if (userRes.data && userRes.data.data && userRes.data.data.nickname) {
        setNickname(userRes.data.data.nickname);
      }
    } catch (error) {
      console.error('유저 정보를 불러오지 못했습니다.', error);
    }

    try {
      const recallRes = await axios.get('/api/ai/recalls', { headers });
      const rawRecalls = recallRes.data?.data || recallRes.data || [];

      const formattedRecalls = rawRecalls.map((card) => ({
        purposeGroupId: card.purposeGroupId || card.projectId,
        purposeName: card.purposeName || card.projectTitle,
        bookmarkId: card.bookmarkId,
        title: card.title,
        thumbnailUrl: card.thumbnailUrl || (card.thumbnails && card.thumbnails[0]) || '',
        url: card.url,
        recallHeadline: card.recallHeadline || card.recommendReason || '저장된 링크를 다시 확인해보세요',
      }));

      setRecallCards(formattedRecalls);
    } catch (error) {
      console.error('AI 리콜 카드를 불러오지 못했습니다.', error);
    }

    try {
      const bookmarkRes = await axios.get('/api/bookmarks?size=6', { headers });
      if (bookmarkRes.data && bookmarkRes.data.data && bookmarkRes.data.data.bookmarks) {
        setRecentLinks(bookmarkRes.data.data.bookmarks);
      }
    } catch (error) {
      console.error('최근 저장한 링크를 불러오지 못했습니다.', error);
    }

    try {
      // 전체를 한 번에 받아 가이드 노출 여부(프로젝트 1개 이상)와 진행 중 목록을 함께 계산
      const projectRes = await axios.get('/api/purpose-groups', { headers });
      const allProjects = projectRes.data?.data || projectRes.data || [];
      const rawProjects = allProjects.filter((item) => item.status === 'IN_PROGRESS');

      setHasAnyProject(allProjects.length > 0);

      const formattedProjects = rawProjects.map((item) => {
        const tags = item.categories
          ? item.categories.map((c) => `#${c.categoryName || c.name}`)
          : [];
        return {
          id: item.purposeGroupId || item.id,
          title: item.purposeName || item.title,
          tags: tags.length > 0 ? tags : ['#일반'],
          status: item.status,
          thumbnails: item.thumbnails || [],
        };
      });

      setProjects(formattedProjects);
    } catch (error) {
      console.error('진행 중인 프로젝트를 불러오지 못했습니다.', error);
      // 조회 실패 시에는 가이드 대신 기존 리콜 배너를 보여준다
      setHasAnyProject(true);
    }
  };

  useEffect(() => {
    fetchHomeData();

    const handleBookmarkSaved = () => {
      fetchHomeData();
    };

    window.addEventListener('bookmarkSaved', handleBookmarkSaved);
    return () => {
      window.removeEventListener('bookmarkSaved', handleBookmarkSaved);
    };
  }, []);

  useEffect(() => {
    if (slideCount <= 1 || isPaused) return;

    autoSlideTimerRef.current = setInterval(() => {
      const slider = sliderRef.current;
      if (!slider) return;

      const cardStep = 278;
      const maxScrollLeft = slider.scrollWidth - slider.clientWidth;

      if (slider.scrollLeft >= maxScrollLeft - 5) {
        slider.scrollTo({
          left: 0,
          behavior: 'smooth',
        });
      } else {
        slider.scrollBy({
          left: cardStep,
          behavior: 'smooth',
        });
      }
    }, 3000);

    return () => {
      if (autoSlideTimerRef.current) {
        clearInterval(autoSlideTimerRef.current);
      }
    };
  }, [slideCount, isPaused]);

  const handleScroll = (direction) => {
    const slider = sliderRef.current;
    if (!slider) return;

    const cardStep = 278;
    const maxScrollLeft = slider.scrollWidth - slider.clientWidth;

    if (direction === 'right') {
      if (slider.scrollLeft >= maxScrollLeft - 5) {
        slider.scrollTo({ left: 0, behavior: 'smooth' });
      } else {
        slider.scrollBy({ left: cardStep, behavior: 'smooth' });
      }
    } else {
      if (slider.scrollLeft <= 5) {
        slider.scrollTo({ left: maxScrollLeft, behavior: 'smooth' });
      } else {
        slider.scrollBy({ left: -cardStep, behavior: 'smooth' });
      }
    }
  };

  if (selectedProject) {
    return (
      <ProjectDetail
        projectData={selectedProject}
        onClose={() => setSelectedProject(null)}
      />
    );
  }

  return (
    <div className="home-container">
      <header className="home-header">
        <img src={logoIcon} alt="Reweave" className="logo" />
      </header>

      <main className="home-content">
        {hasAnyProject !== null && (
        <section className="section today-section">
          <div className="section-title">
            {showGuide ? (
              <h2>
                {nickname}님을 위한 <span className="highlight guide-highlight">리위브 사용가이드</span>
              </h2>
            ) : (
              <h2>
                {nickname}님을 위한 <span className="highlight">오늘의 링크 다시보기</span>
              </h2>
            )}
          </div>

          <div
            className={`slider-wrapper ${slideCount >= 3 ? 'has-arrows' : ''}`}
            onMouseEnter={() => setIsPaused(true)}
            onMouseLeave={() => setIsPaused(false)}
            onTouchStart={() => setIsPaused(true)}
            onTouchEnd={() => setIsPaused(false)}
          >
            {slideCount >= 3 && (
              <button
                className="slider-arrow left"
                onClick={() => handleScroll('left')}
                type="button"
              >
                <img src={leftArrowIcon} alt="이전" />
              </button>
            )}

            <div className="card-slider" ref={sliderRef}>
              {showGuide ? (
                GUIDE_CARDS.map((card) => (
                  <div
                    key={card.id}
                    className={`today-card guide-card${card.url ? ' is-link' : ''}`}
                    style={{ backgroundImage: `url(${card.image})` }}
                    onClick={() => handleGuideClick(card)}
                    role={card.url ? 'link' : undefined}
                  >
                    <div className="card-info">
                      <h4>{card.title}</h4>
                      <span className="card-tag">{card.caption}</span>
                    </div>
                  </div>
                ))
              ) : recallCards.length > 0 ? (
                recallCards.map((card) => (
                  <div
                    key={card.purposeGroupId}
                    className="today-card"
                    style={{
                      cursor: 'pointer',
                      backgroundImage: card.thumbnailUrl ? `url(${card.thumbnailUrl})` : 'none',
                    }}
                    onClick={() =>
                      openProjectDetail({ id: card.purposeGroupId, title: card.purposeName })
                    }
                  >
                    <div className="card-info">
                      <span className="card-tag">{card.purposeName}</span>
                      <h4>{card.recallHeadline}</h4>
                    </div>
                  </div>
                ))
              ) : (
                <div className="empty-message">
                  오늘 추천된 리콜 카드가 없어요.
                </div>
              )}
            </div>

            {slideCount >= 3 && (
              <button
                className="slider-arrow right"
                onClick={() => handleScroll('right')}
                type="button"
              >
                <img src={rightArrowIcon} alt="다음" />
              </button>
            )}
          </div>
        </section>
        )}

        <section className="section project-section">
          <div className="section-header">
            <h2>진행 중인 프로젝트</h2>
          </div>
          <div className="project-grid">
            {projects.length > 0 ? (
              projects.map((item) => (
                <div
                  key={item.id}
                  className="project-card"
                  onClick={() => openProjectDetail(item)}
                  style={{ cursor: 'pointer' }}
                >
                  <div className="project-top">
                    <span className="project-title">{item.title}</span>
                    <img src={arrowRightIcon} alt="이동" className="arrow-icon" />
                  </div>
                  <div className="project-tags">
                    {item.tags.map((tag, idx) => (
                      <span key={idx} className="tag-chip">
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              ))
            ) : (
              <p className="empty-message">
                진행 중인 프로젝트가 없어요.
              </p>
            )}
          </div>
        </section>

        <section className="section recent-section">
          <div className="section-header">
            <h2>최근에 저장한 링크</h2>
          </div>
          <div className="recent-list">
            {recentLinks.length > 0 ? (
              recentLinks.map((item) => (
                <div
                  key={item.bookmarkId}
                  className="recent-card"
                  style={{ cursor: 'pointer' }}
                  onClick={() => openLink(item.bookmarkId)}
                >
                  <div className="recent-thumb">
                    <img
                      src={item.thumbnailUrl || defaultIcon}
                      alt="미리보기"
                      className={item.thumbnailUrl ? 'thumb-img' : 'icon-img'}
                    />
                  </div>
                  <div className="recent-info">
                    <p className="recent-title">{item.title}</p>
                    {/* 목록 API가 summary를 내려주면 표시 (백엔드 반영 전에는 숨김) */}
                    {item.summary && <p className="recent-summary">{item.summary}</p>}
                    <span className="recent-tag">#{item.categoryName || '미분류'}</span>
                  </div>
                </div>
              ))
            ) : (
              <p className="empty-message">최근 저장한 링크가 없어요.</p>
            )}
          </div>
        </section>
      </main>
    </div>
  );
};

export default Home;