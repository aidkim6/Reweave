import React, { useState, useEffect } from 'react';
import './ProjectForm.scss';

import backIcon from '../../assets/back-arrow.svg';
import clearIcon from '../../assets/x.svg'; 

const ProjectForm = ({ mode = 'create', projectData = null, onClose, onSubmit }) => {
  const isEdit = mode === 'edit';

  const [title, setTitle] = useState('');

  const [availableCategories, setAvailableCategories] = useState([
    { categoryId: 1, categoryName: '청소' },
    { categoryId: 2, categoryName: '여행' },
    { categoryId: 3, categoryName: '쇼핑' },
    { categoryId: 4, categoryName: '맛집' },
    { categoryId: 5, categoryName: '디자인' },
    { categoryId: 6, categoryName: '취업준비' },
    { categoryId: 7, categoryName: '포트폴리오' },
    { categoryId: 8, categoryName: '뜨개질' },
    { categoryId: 9, categoryName: '요리' },
  ]);
  const [selectedCategories, setSelectedCategories] = useState([]);
  // 새 디자인: 상태는 '진행 중' / '완료' 두 가지, 생성 시 '진행 중'이 기본 선택
  const [status, setStatus] = useState(isEdit ? null : '진행 중');
  const [isLoading, setIsLoading] = useState(false);
  
  const [showExitModal, setShowExitModal] = useState(false);

  const availableStatuses = ['진행 중', '완료'];

  const statusToApi = {
    '시작 전': 'NOT_STARTED',
    '진행 중': 'IN_PROGRESS',
    '완료': 'COMPLETED'
  };

  // '시작 전'은 더 이상 선택지에 없으므로 기존 NOT_STARTED 프로젝트는 '진행 중'으로 표시
  // (그대로 저장하면 /status 호출로 IN_PROGRESS로 바뀐다)
  const statusFromApi = {
    'NOT_STARTED': '진행 중',
    'IN_PROGRESS': '진행 중',
    'COMPLETED': '완료'
  };

  const isValid = title.trim().length > 0 && selectedCategories.length > 0 && status !== null;
  const isDirty =
    title.trim().length > 0 ||
    selectedCategories.length > 0 ||
    (!isEdit && status !== '진행 중');


  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const token = localStorage.getItem('accessToken');
        const response = await fetch('/api/categories', {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { 'Authorization': `Bearer ${token}` } : {})
          }
        });

        if (!response.ok) return;

        const result = await response.json();
        const categoriesData = result.data?.categories || result.data || result;
        
        if (Array.isArray(categoriesData) && categoriesData.length > 0) {
          setAvailableCategories(categoriesData);
        }
      } catch (error) {
        console.error('카테고리 조회 에러 (기본 목록 유지):', error);
      }
    };

    fetchCategories();
  }, []);


  useEffect(() => {
    if (isEdit && projectData) {
      setTitle(projectData.purposeName || projectData.title || '');
      

      if (projectData.categoryIds) {
        setSelectedCategories(projectData.categoryIds);
      } else if (projectData.categories) {
        setSelectedCategories(projectData.categories.map(c => c.categoryId || c.id));
      }

      const rawStatus = projectData.rawStatus || projectData.status;
      setStatus(statusFromApi[rawStatus] || (availableStatuses.includes(rawStatus) ? rawStatus : '진행 중'));
    }
  }, [isEdit, projectData]);

  const handleCategoryToggle = (catId) => {
    if (selectedCategories.includes(catId)) {
      setSelectedCategories(selectedCategories.filter((id) => id !== catId));
    } else {
      setSelectedCategories([...selectedCategories, catId]);
    }
  };

  const handleStatusToggle = (st) => {
    if (status === st) {
      setStatus(null);
    } else {
      setStatus(st);
    }
  };

  const handleClearTitle = () => {
    setTitle('');
  };

  const handleBackClick = () => {
    if (isDirty) {
      setShowExitModal(true);
    } else {
      onClose();
    }
  };

  const handleSubmit = async () => {
    if (!isValid || isLoading) return;

    try {
      setIsLoading(true);

      const apiStatus = statusToApi[status] || 'IN_PROGRESS';
      const projectId = isEdit ? projectData.purposeGroupId || projectData.id : null;

      // 수정 API(PATCH /{id})는 이름·카테고리만 받으므로 status는 생성 시에만 보낸다.
      const requestBody = isEdit
        ? { purposeName: title, categoryIds: selectedCategories }
        : { purposeName: title, status: apiStatus, categoryIds: selectedCategories };

      const token = localStorage.getItem('accessToken');
      const headers = {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      };
      const url = isEdit ? `/api/purpose-groups/${projectId}` : `/api/purpose-groups`;
      const method = isEdit ? 'PATCH' : 'POST';

      const response = await fetch(url, {
        method: method,
        headers,
        body: JSON.stringify(requestBody),
      });

      if (!response.ok) {
        throw new Error('프로젝트 저장에 실패했습니다.');
      }

      let result = await response.json();

      // 상태는 전용 API(PATCH /{id}/status)로 변경한다. 바뀐 경우에만 호출.
      if (isEdit) {
        const originalStatus =
          projectData.rawStatus || statusToApi[projectData.status] || projectData.status;

        if (apiStatus !== originalStatus) {
          const statusResponse = await fetch(`/api/purpose-groups/${projectId}/status`, {
            method: 'PATCH',
            headers,
            body: JSON.stringify({ status: apiStatus }),
          });

          if (statusResponse.ok) {
            result = await statusResponse.json();
          } else {
            // 이름·카테고리는 이미 저장됐으므로 목록은 새로고침하고 상태 실패만 알린다.
            alert('프로젝트 정보는 저장됐지만 상태 변경에 실패했습니다. 다시 시도해주세요.');
          }
        }
      }

      if (onSubmit) {
        onSubmit(result.data || result);
      } else {
        onClose();
      }
    } catch (error) {
      console.error('API 연동 에러:', error);
      alert(error.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="project-form-container">
      <header className="form-header">
        <div className="header-left">
          <button className="back-btn" onClick={handleBackClick} type="button">
            <img src={backIcon} alt="뒤로가기" />
          </button>
          <h1>{isEdit ? '프로젝트 수정하기' : '새 프로젝트 만들기'}</h1>
        </div>
        <button
          className={`submit-btn ${isValid && !isLoading ? 'active' : ''}`}
          onClick={handleSubmit}
          type="button"
          disabled={!isValid || isLoading}
        >
          {isLoading ? '저장 중...' : '완료'}
        </button>
      </header>

      <main className="form-content">
        <section className="form-section title-section">
          <label className="section-label">프로젝트 제목</label>
          <div className="input-box">
            <input
              type="text"
              placeholder="프로젝트 제목 추가 (ex 오사카 맛집 모음집)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />

            {title.length > 0 && (
              <button className="clear-btn" onClick={handleClearTitle} type="button">
                <img src={clearIcon} alt="지우기" />
              </button>
            )}
          </div>
        </section>

        <section className="form-section category-section">
          <label className="section-label">참조할 카테고리 선택</label>
          <div className="category-chip-grid">
            {availableCategories.map((cat) => {
              const catId = cat.categoryId || cat.id;
              const catName = cat.categoryName || cat.name;
              const isSelected = selectedCategories.includes(catId);
              
              return (
                <button
                  key={catId}
                  type="button"
                  className={`form-category-chip ${isSelected ? 'selected' : ''}`}
                  onClick={() => handleCategoryToggle(catId)}
                >
                  {catName}
                </button>
              );
            })}
          </div>
        </section>

        <section className="form-section status-section">
          <div className="section-label-group">
            <label className="section-label">프로젝트 상태 설정</label>
            <p className="section-desc">프로젝트 상태에 따라 추천 컨텐츠가 변경됩니다!</p>
          </div>
          <div className="status-toggle-group">
            {availableStatuses.map((st) => {
              const isSelected = status === st;
              return (
                <button
                  key={st}
                  type="button"
                  className={`status-toggle-btn ${isSelected ? 'selected' : ''}`}
                  onClick={() => handleStatusToggle(st)}
                >
                  {st}
                </button>
              );
            })}
          </div>
        </section>
      </main>

      {showExitModal && (
        <div className="exit-modal-overlay">
          <div className="exit-modal-card">
            <div className="modal-text-group">
              <p className="modal-description">
                <span className="highlight-text">완료 버튼</span>을 누르지 않으면
                <br />
                변경사항이 저장되지 않습니다
              </p>
            </div>
            <div className="modal-button-group">
              <button
                type="button"
                className="exit-btn"
                onClick={onClose}
              >
                나가기
              </button>
              <button
                type="button"
                className="cancel-btn"
                onClick={() => setShowExitModal(false)}
              >
                취소
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProjectForm;