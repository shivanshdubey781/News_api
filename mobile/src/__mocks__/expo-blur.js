'use strict';

const React = require('react');
const { View } = require('react-native');

function BlurView({ children, style, ...rest }) {
  return React.createElement(
    View,
    { testID: 'blur-view', style, ...rest },
    children,
  );
}

const BlurTargetView = React.forwardRef(function BlurTargetView(
  { children, style, ...rest },
  ref,
) {
  return React.createElement(
    View,
    { ref, testID: 'blur-target-view', style, ...rest },
    children,
  );
});

module.exports = {
  BlurView,
  BlurTargetView,
};
