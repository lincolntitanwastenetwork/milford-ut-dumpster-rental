(function () {
  var form = document.getElementById("quote-form");
  if (!form) return;

  var statusBox = document.getElementById("form-status");
  var startedField = form.querySelector("#form-started-at");
  if (startedField) startedField.value = String(Date.now());

  var sizeField = form.querySelector("#dumpster-size");
  var params = new URLSearchParams(window.location.search);
  var requestedSize = params.get("size");
  if (sizeField && requestedSize) {
    var option = sizeField.querySelector('option[value="' + requestedSize + '"]');
    if (option) sizeField.value = requestedSize;
  }

  var dateField = form.querySelector("#delivery-date");
  if (dateField && !dateField.min) {
    var today = new Date();
    var iso = today.toISOString().slice(0, 10);
    dateField.min = iso;
  }

  function showError(field, message) {
    field.setAttribute("aria-invalid", "true");
    var errId = field.id + "-error";
    var err = document.getElementById(errId);
    if (!err) {
      err = document.createElement("p");
      err.id = errId;
      err.className = "field-error";
      field.insertAdjacentElement("afterend", err);
    }
    err.textContent = message;
    field.setAttribute("aria-describedby", errId);
  }

  function clearError(field) {
    field.removeAttribute("aria-invalid");
    var err = document.getElementById(field.id + "-error");
    if (err) err.remove();
    var hintId = field.getAttribute("data-hint");
    if (hintId) field.setAttribute("aria-describedby", hintId);
    else field.removeAttribute("aria-describedby");
  }

  function validEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  }

  function validPhone(value) {
    if (!value) return true;
    var digits = value.replace(/\D/g, "");
    return digits.length >= 10 && digits.length <= 15;
  }

  function turnstileToken() {
    var hidden = form.querySelector('[name="cf-turnstile-response"]');
    if (hidden && hidden.value) return hidden.value;
    if (window.turnstile && typeof window.turnstile.getResponse === "function") {
      return window.turnstile.getResponse() || "";
    }
    return "";
  }

  function setBusy(busy) {
    var button = form.querySelector('button[type="submit"]');
    if (button) button.disabled = busy;
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    var fields = [
      form.querySelector("#full-name"),
      form.querySelector("#email"),
      form.querySelector("#phone"),
      form.querySelector("#project-location"),
      form.querySelector("#dumpster-size"),
      form.querySelector("#project-type"),
      form.querySelector("#delivery-date"),
      form.querySelector("#message"),
    ];
    fields.forEach(clearError);

    var firstInvalid = null;
    function fail(field, message) {
      showError(field, message);
      if (!firstInvalid) firstInvalid = field;
    }

    var name = form.querySelector("#full-name");
    var email = form.querySelector("#email");
    var phone = form.querySelector("#phone");
    var locationField = form.querySelector("#project-location");
    var size = form.querySelector("#dumpster-size");
    var type = form.querySelector("#project-type");
    var date = form.querySelector("#delivery-date");
    var message = form.querySelector("#message");
    var honeypot = form.querySelector("#website");

    if (!name.value.trim()) fail(name, "Enter your name.");
    if (!email.value.trim()) fail(email, "Enter your email address.");
    else if (!validEmail(email.value.trim())) fail(email, "Enter a valid email address.");
    if (!validPhone(phone.value.trim())) fail(phone, "Enter a phone number with at least 10 digits, or leave this blank.");
    if (!locationField.value.trim()) fail(locationField, "Enter the project address or ZIP code.");
    if (!size.value) fail(size, "Choose a dumpster size.");
    if (!type.value) fail(type, "Choose a project type.");
    if (!date.value) fail(date, "Choose a preferred delivery date.");

    if (firstInvalid) {
      statusBox.hidden = false;
      statusBox.className = "form-status error";
      statusBox.textContent = "Please fix the highlighted fields and try again.";
      firstInvalid.focus();
      return;
    }

    var token = turnstileToken();
    if (!token) {
      statusBox.hidden = false;
      statusBox.className = "form-status error";
      statusBox.textContent = "Complete the spam check, then send the quote request again.";
      return;
    }

    setBusy(true);
    statusBox.hidden = true;

    fetch(form.action, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        name: name.value.trim(),
        email: email.value.trim(),
        phone: phone.value.trim(),
        project_location: locationField.value.trim(),
        dumpster_size: size.value,
        project_type: type.value,
        delivery_date: date.value,
        message: message.value.trim(),
        website: honeypot ? honeypot.value : "",
        form_started_at: startedField ? startedField.value : "",
        "cf-turnstile-response": token,
      }),
    })
      .then(function (response) {
        return response.json().then(function (data) {
          return { response: response, data: data };
        });
      })
      .then(function (result) {
        if (result.data && result.data.ok === true) {
          form.hidden = true;
          statusBox.hidden = false;
          statusBox.className = "form-status success";
          statusBox.setAttribute("tabindex", "-1");
          statusBox.textContent =
            "Thank you, " +
            name.value.trim() +
            ". Your dumpster rental quote request was sent. We will follow up by email.";
          statusBox.focus();
          return;
        }
        var errorText =
          (result.data && result.data.error) ||
          "The quote request could not be sent. Please try again.";
        statusBox.hidden = false;
        statusBox.className = "form-status error";
        statusBox.textContent = errorText;
        if (window.turnstile && typeof window.turnstile.reset === "function") {
          window.turnstile.reset();
        }
      })
      .catch(function () {
        statusBox.hidden = false;
        statusBox.className = "form-status error";
        statusBox.textContent = "The quote request could not be sent. Please try again.";
        if (window.turnstile && typeof window.turnstile.reset === "function") {
          window.turnstile.reset();
        }
      })
      .finally(function () {
        setBusy(false);
      });
  });
})();
