document.addEventListener('DOMContentLoaded', function() {
  
  const customInput = document.getElementById('custom-keyword');
  const counter = document.getElementById('match-counter');
  const list = document.getElementById('tab-list');

  // --- 1. INTERACTIVE LIVE SEARCH ---
  if (customInput) {
    customInput.addEventListener('input', () => {
      const query = customInput.value.toLowerCase().trim();
      
      chrome.tabs.query({}, (tabs) => {
        const filteredTabs = tabs.filter(tab => 
          tab.title.toLowerCase().includes(query) || 
          tab.url.toLowerCase().includes(query)
        );

        // Update Counter
        if (counter) counter.innerText = `${filteredTabs.length} tabs`;

        // Update the list visually
        displayInteractiveList(filteredTabs);
      });
    });
  }

  // --- 2. SWITCH TO WORKSPACE (The Isolation Button) ---
  const customBtn = document.getElementById('btn-custom');
  if (customBtn) {
    customBtn.addEventListener('click', () => {
      const keyword = customInput.value.trim().toLowerCase();
      if (keyword) {
        groupTabsByKey([keyword]);
      } else {
        alert("Enter a keyword to isolate those tabs into a new window.");
      }
    });
  }

  // --- 3. LIST ALL TABS BUTTON ---
  const listBtn = document.getElementById('btn-list');
  if (listBtn) {
    listBtn.addEventListener('click', () => {
      chrome.tabs.query({}, (tabs) => {
        displayInteractiveList(tabs, true); // True means group by domain
      });
    });
  }

  // --- 4. SMART GROUP BY DOMAIN ---
  const groupBtn = document.getElementById('btn-group');
  if (groupBtn) {
    groupBtn.addEventListener('click', async () => {
      const tabs = await chrome.tabs.query({ currentWindow: true });
      const grouped = groupTabsByDomain(tabs);
      for (const domain in grouped) {
        const tabIds = grouped[domain].map(tab => tab.id);
        if (tabIds.length > 1) {
          const groupId = await chrome.tabs.group({ tabIds: tabIds });
          await chrome.tabGroups.update(groupId, { title: domain.toUpperCase() });
        }
      }
    });
  }

  // --- 5. REMOVE DUPLICATES ---
  const clearBtn = document.getElementById("btn-clear");
  if (clearBtn) {
    clearBtn.addEventListener("click", async () => {
      const tabs = await chrome.tabs.query({ currentWindow: true });
      const seenUrls = new Set();
      const duplicates = [];

      tabs.forEach(tab => {
        if (seenUrls.has(tab.url)) {
          duplicates.push(tab.id);
        } else {
          seenUrls.add(tab.url);
        }
      });

      if (duplicates.length > 0) {
        await chrome.tabs.remove(duplicates);
        alert(`Cleared ${duplicates.length} duplicates!`);
        location.reload();
      } else {
        alert("No duplicates found.");
      }
    });
  }
});

// --- HELPER FUNCTIONS ---

function displayInteractiveList(tabs, groupByDomain = false) {
  const list = document.getElementById('tab-list');
  list.innerHTML = "";

  if (groupByDomain) {
    const grouped = groupTabsByDomain(tabs);
    Object.entries(grouped).forEach(([domain, domainTabs]) => {
      const header = document.createElement('li');
      header.className = "domain-header";
      header.innerHTML = `<strong>${domain} (${domainTabs.length})</strong>`;
      list.appendChild(header);
      
      domainTabs.forEach(tab => createTabItem(tab, list));
    });
  } else {
    tabs.forEach(tab => createTabItem(tab, list));
  }
}

function createTabItem(tab, container) {
  const li = document.createElement('li');
  const icon = tab.favIconUrl || 'icons/icon16.png';
  
  li.innerHTML = `
    <img src="${icon}" width="16" height="16">
    <span>${tab.title}</span>
  `;

  // Interaction: Clicking a tab in the list activates it
  li.addEventListener('click', () => {
    chrome.tabs.update(tab.id, { active: true });
    chrome.windows.update(tab.windowId, { focused: true });
  });

  container.appendChild(li);
}

function groupTabsByDomain(tabs) {
  return tabs.reduce((groups, tab) => {
    try {
      const url = new URL(tab.url);
      const domain = url.hostname.replace('www.', '');
      if (!groups[domain]) groups[domain] = [];
      groups[domain].push(tab);
    } catch (e) {
      if (!groups["Other"]) groups["Other"] = [];
      groups["Other"].push(tab);
    }
    return groups;
  }, {});
}

function groupTabsByKey(keywords) {
  chrome.tabs.query({}, (tabs) => {
    const matchedTabs = tabs.filter(t => 
      keywords.some(word => t.url.toLowerCase().includes(word) || t.title.toLowerCase().includes(word))
    );
    
    const tabIds = matchedTabs.map(t => t.id);
    if (tabIds.length > 0) {
      chrome.windows.create({ tabId: tabIds[0] }, (newWindow) => {
        if (tabIds.length > 1) {
          chrome.tabs.move(tabIds.slice(1), { windowId: newWindow.id, index: -1 });
        }
      });
    }
  });
}