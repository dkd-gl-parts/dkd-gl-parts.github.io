"use strict";

document.addEventListener("click", function (event) {
  if (event.target.closest("button[data-close-return-preview]")) window.close();
});
