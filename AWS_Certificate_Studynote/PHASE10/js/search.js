
/*
 * search.js
 * AWS 학습 노트 통합 검색 기능
 * Phase 9 - Search Experience Enhancement
 */

document.addEventListener("DOMContentLoaded", () => {

    // ==============================
    // 1. 검색 대상 데이터 수집
    // ==============================

    const sections = Array.from(
        document.querySelectorAll(
            "#study-page main section[id][data-domain][data-level]"
        )
    );

    const searchData = sections.map(section => {
        const title = section.querySelector("h2.t");

        return {
            id: section.id,
            title: title ? title.textContent.trim() : section.id,
            // 공백을 미리 정리해야 미리보기의 위치 계산이 어긋나지 않음
            content: section.textContent.replace(/\s+/g, " ").trim(),
            domain: section.dataset.domain,
            level: section.dataset.level
        };
    });

    // 검색 범위 관련 HTML 요소
    const studyPage = document.getElementById("study-page");

    const scopeButtons = Array.from(
        document.querySelectorAll(".search-scope-button")
    );

    const scopeDescription = document.getElementById(
        "search-scope-description"
    );

    // 기본 검색 범위
    let selectedScope = "current";

    const domainNames = {
        "1": "클라우드 개념",
        "2": "보안 및 규정 준수",
        "3": "클라우드 기술 및 서비스",
        "4": "요금 및 지원"
    };

    // ==============================
    // 2. 검색어 정규화
    // ==============================

    function normalize(text) {
        return text
            .toLowerCase()
            .replace(/\s+/g, " ")
            .trim();
    }

    // ==============================
    // 3. 검색 범위 안내 문구
    // ==============================

    // 선택된 검색 범위 버튼 표시
    function updateScopeButtons() {

        scopeButtons.forEach(button => {

            const isSelected =
                button.dataset.searchScope === selectedScope;

            button.setAttribute(
                "aria-pressed",
                String(isSelected)
            );
        });
    }

    function updateScopeDescription() {

    if (!scopeDescription) {
        return;
    }

    if (selectedScope === "all") {
        scopeDescription.textContent =
            "전체 학습 노트에서 검색합니다.";
        return;
    }

    const mode = studyPage?.dataset.currentMode;

    if (mode === "advanced") {
        scopeDescription.textContent =
            "Advanced Topics의 심화 콘텐츠에서 검색합니다.";
        return;
    }

    const domainName = domainNames[mode];

    scopeDescription.textContent = domainName
        ? `현재 학습 영역(Domain ${mode}: ${domainName})에서 검색합니다.`
        : "현재 선택한 학습 영역에서 검색합니다.";
}

    // 학습 영역이 변경되면 안내 문구와 검색 결과 갱신
    if (studyPage) {
        const modeObserver = new MutationObserver(() => {
            updateScopeDescription();

            const searchInput = document.getElementById("site-search");

            if (searchInput?.value.trim()) {
                search(
                    searchInput.value,
                    document.getElementById("search-results"),
                    searchInput
                );
            }
        });

        modeObserver.observe(studyPage, {
            attributes: true,
            attributeFilter: ["data-current-mode"]
        });
    }

    // ==============================
    // 4. 검색 결과 미리보기 생성
    // ==============================

    function createSnippet(content, keywords) {

        const normalizedContent = normalize(content);

        let matchIndex = -1;

        for (const keyword of keywords) {
            const index = normalizedContent.indexOf(keyword);

            if (index !== -1) {
                matchIndex = index;
                break;
            }
        }

        if (matchIndex === -1) {
            return content.slice(0, 100) + "...";
        }

        const start = Math.max(0, matchIndex - 35);
        const end = Math.min(content.length, matchIndex + 85);

        return (
            (start > 0 ? "..." : "") +
            content.slice(start, end) +
            (end < content.length ? "..." : "")
        );
    }

    // ==============================
    // 4-1. 섹션 안의 정확한 위치로 이동
    // ==============================

    function findTarget(section, keywords) {
        const elements = Array.from(
            section.querySelectorAll("h2, h3, h4, p, li, tr, div")
        );
        const hasAll = el => keywords.every(k => normalize(el.textContent).includes(k));
        const hasAny = el => keywords.some(k => normalize(el.textContent).includes(k));
        // 자식 중에 조건을 만족하는 요소가 없는, 가장 안쪽 요소
        const deepest = test => elements.find(el =>
            test(el) && !elements.some(c => c !== el && el.contains(c) && test(c))
        );

        // 우선순위: 소제목 > 검색어를 모두 포함한 본문 > 하나라도 포함한 본문
        return (
            elements.find(el => /^H[234]$/.test(el.tagName) && hasAll(el)) ||
            deepest(hasAll) ||
            deepest(hasAny) ||
            section
        );
    }

    function scrollToMatch(sectionId, keywords) {
        const section = document.getElementById(sectionId);
        if (!section) {
            return;
        }

        // ui.js가 학습 영역을 전환하고 섹션으로 이동한 뒤에 실행
        setTimeout(() => {
            const target = findTarget(section, keywords);
            target.scrollIntoView({ block: "center" });
            target.animate(
                [{ backgroundColor: "rgba(255, 200, 0, 0.45)" }, { backgroundColor: "transparent" }],
                { duration: 2000 }
            );
        }, 100);
    }

    // ==============================
    // 5. 검색 결과 출력
    // ==============================

    function renderResults(
        results,
        keywords,
        resultsContainer,
        searchInput,
        showFallback,
        onFallback
    ) {

        resultsContainer.replaceChildren();

        const count = document.createElement("p");
        count.className = "search-count";
        count.textContent = `검색 결과 ${results.length}개`;

        resultsContainer.appendChild(count);

        if (results.length === 0) {

            const message = document.createElement("p");
            message.className = "search-empty";
            message.textContent = "검색 결과가 없습니다.";

            resultsContainer.appendChild(message);

            // 현재 학습 영역에서 결과가 없으면
            // 전체 검색으로 전환할 수 있는 안내 표시
            if (showFallback) {

                const fallback = document.createElement("div");
                fallback.className = "search-fallback";

                const description = document.createElement("p");
                description.textContent =
                    "전체 학습 노트에서 다시 검색해 볼까요?";

                const button = document.createElement("button");
                button.type = "button";
                button.textContent = "전체 학습 노트에서 검색";

                button.addEventListener("click", onFallback);

                fallback.appendChild(description);
                fallback.appendChild(button);

                resultsContainer.appendChild(fallback);
            }

            return;
        }

        results.forEach(item => {

            const link = document.createElement("a");
            link.href = `#${item.id}`;
            link.className = "search-result";

            // 학습 주제 제목
            const title = document.createElement("strong");
            title.textContent = item.title;

            // 소속 도메인 및 학습 수준
            const meta = document.createElement("span");
            meta.className = "search-meta";

            const levelLabel = item.level === "advanced"
                ? "Advanced Topics"
                : "기본 학습";

            meta.textContent =
                `Domain ${item.domain} · ${levelLabel}`;

            // 검색어가 포함된 본문 일부
            const snippet = document.createElement("p");
            snippet.textContent = createSnippet(
                item.content,
                keywords
            );

            link.appendChild(title);
            link.appendChild(meta);
            link.appendChild(snippet);

            // 결과 클릭 시 해당 검색창 초기화
            link.addEventListener("click", () => {
                searchInput.value = "";
                resultsContainer.replaceChildren();
                scrollToMatch(item.id, keywords);
            });

            resultsContainer.appendChild(link);
        });
    }

    // ==============================
    // 6. 검색 실행
    // ==============================

    function search(query, resultsContainer, searchInput) {

        const normalizedQuery = normalize(query);

        resultsContainer.replaceChildren();

        if (!normalizedQuery) {
            return;
        }

        const keywords = normalizedQuery.split(" ");

        // Home 검색은 항상 전체 학습 노트를 대상으로 함
        const isHomeSearch =
            resultsContainer.id === "home-search-results";

        const activeScope = isHomeSearch
            ? "all"
            : selectedScope;

        const currentMode = studyPage?.dataset.currentMode;

        // 1. 검색 범위에 맞는 콘텐츠 필터링
        const scopedData = searchData.filter(item => {

            if (activeScope === "all") {
                return true;
            }

            if (currentMode === "advanced") {
                return item.level === "advanced";
            }

            return item.domain === currentMode;
        });

        // 2. 모든 검색어가 포함된 주제만 추출
        const results = scopedData.filter(item => {

            const searchableText = normalize(
                item.title + " " + item.content
            );

            return keywords.every(keyword =>
                searchableText.includes(keyword)
            );
        });

        // 3. 제목에 검색어가 포함된 결과 우선 표시
        results.sort((a, b) => {

            const aMatch = keywords.some(keyword =>
                normalize(a.title).includes(keyword)
            );

            const bMatch = keywords.some(keyword =>
                normalize(b.title).includes(keyword)
            );

            return Number(bMatch) - Number(aMatch);
        });

        // 현재 범위에서 결과가 없을 때만 전체 검색 전환 제공
        const showFallback =
            !isHomeSearch &&
            activeScope === "current" &&
            results.length === 0;

        renderResults(
            results,
            keywords,
            resultsContainer,
            searchInput,
            showFallback,
            () => {

                selectedScope = "all";

                updateScopeButtons();
                updateScopeDescription();

                // 검색어를 유지한 채 전체 검색 실행
                search(
                    searchInput.value,
                    resultsContainer,
                    searchInput
                );
            }
        );
    }

    // ==============================
    // 7. 검색창 초기화 함수
    // ==============================

    function initializeSearch(inputId, resultsId) {

        const searchInput = document.getElementById(inputId);
        const searchResults = document.getElementById(resultsId);

        if (!searchInput || !searchResults) {
            console.warn(
                `${inputId} 또는 ${resultsId} 요소를 찾을 수 없습니다.`
            );
            return;
        }

        // 검색창 입력 이벤트
        searchInput.addEventListener("input", () => {
            search(
                searchInput.value,
                searchResults,
                searchInput
            );
        });

        // ESC 키를 누르면 검색 초기화
        searchInput.addEventListener("keydown", event => {

            if (event.key === "Escape") {
                searchInput.value = "";
                searchResults.replaceChildren();
                searchInput.blur();
            }
        });
    }

    // ==============================
    // 8. Home / Study 검색창 연결
    // ==============================

    initializeSearch(
        "home-site-search",
        "home-search-results"
    );

    initializeSearch(
        "site-search",
        "search-results"
    );

    // 검색 범위 변경 이벤트
    // 검색 범위 버튼 클릭 이벤트
    scopeButtons.forEach(button => {

        button.addEventListener("click", () => {

            selectedScope = button.dataset.searchScope;

            updateScopeButtons();
            updateScopeDescription();

            const searchInput = document.getElementById("site-search");

            // 기존 검색어가 있다면 변경된 범위로 즉시 재검색
            if (searchInput?.value.trim()) {
                search(
                    searchInput.value,
                    document.getElementById("search-results"),
                    searchInput
                );
            }
        });
    });

// 초기 버튼 및 안내 문구 설정
    updateScopeButtons();
    updateScopeDescription();

    console.log(
        `통합 검색 기능이 준비되었습니다. 검색 대상: ${searchData.length}개 주제`
    );

});
